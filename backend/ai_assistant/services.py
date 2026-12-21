import json
import logging
import re

from django.conf import settings
from django.core.serializers.json import DjangoJSONEncoder

from companies.models import Company

from . import tools

log = logging.getLogger(__name__)
MAX_TOOL_ROUNDS = 4


def _system_prompt(user):
    company = Company.current()
    return (
        f"You are the ERP assistant for {company.name}, a multi-branch retailer. Currency: {company.currency}. "
        f"You are talking to {user.get_full_name()} ({user.get_role_display()}).\n"
        "Use the tools for any business figure. Never invent numbers. "
        "Format money with thousands separators and 2 decimals, prefixed with the currency, e.g. NPR 12,500.00. "
        "Answer in concise Markdown: a short heading or lead sentence, then bullets or a small table. "
        "End with one practical recommendation when the data suggests one. "
        "Only call draft_reorder_purchase_orders when the user explicitly asks you to create or draft reorders."
    )


def _dumps(data):
    return json.dumps(data, cls=DjangoJSONEncoder, default=str)


def ask_ai(question, user, history=None):
    """Returns (answer_markdown, tools_used)."""
    if not settings.GROQ_API_KEY:
        return fallback_answer(question, user)
    try:
        return _ask_groq(question, user, history or [])
    except Exception:  # network, quota, model errors → still give a useful answer
        log.exception("Groq call failed; using rule-based fallback")
        answer, used = fallback_answer(question, user)
        return answer + "\n\n_The language model was unavailable, so this answer was generated from ERP data directly._", used


def _ask_groq(question, user, history):
    from groq import Groq

    client = Groq(api_key=settings.GROQ_API_KEY)
    messages = [{"role": "system", "content": _system_prompt(user)}, *history[-12:],
                {"role": "user", "content": question}]
    used = []
    for _ in range(MAX_TOOL_ROUNDS):
        response = client.chat.completions.create(
            model=settings.GROQ_MODEL, messages=messages, tools=tools.schemas(), tool_choice="auto", temperature=0.2,
        )
        message = response.choices[0].message
        if not message.tool_calls:
            return message.content or "", used
        messages.append({
            "role": "assistant", "content": message.content or "",
            "tool_calls": [{"id": c.id, "type": "function",
                            "function": {"name": c.function.name, "arguments": c.function.arguments}}
                           for c in message.tool_calls],
        })
        for call in message.tool_calls:
            try:
                args = json.loads(call.function.arguments or "{}")
            except json.JSONDecodeError:
                args = {}
            used.append(call.function.name)
            result = tools.call(call.function.name, args, user)
            messages.append({"role": "tool", "tool_call_id": call.id, "content": _dumps(result)})
    final = client.chat.completions.create(model=settings.GROQ_MODEL, messages=messages, temperature=0.2)
    return final.choices[0].message.content or "", used


# --------------------------------------------------------------------------
# Rule-based fallback so the assistant works without an API key.
# --------------------------------------------------------------------------

def _money(value, cur):
    return f"{cur} {float(value or 0):,.2f}"


def _period(q):
    for key, words in [("today", ["today"]), ("7d", ["week", "7 day"]), ("ytd", ["year", "ytd"]),
                       ("mtd", ["this month", "mtd"]), ("90d", ["quarter", "90"])]:
        if any(w in q for w in words):
            return key
    return "30d"


def fallback_answer(question, user):
    q = question.lower()
    cur = Company.current().currency

    if re.search(r"(create|draft|generate|make).*(reorder|purchase order|po)", q):
        result = tools.call("draft_reorder_purchase_orders", {}, user)
        if "error" in result:
            return result["error"], ["draft_reorder_purchase_orders"]
        if not result["created"]:
            return "No reorder drafts were needed: every low-stock item is either covered by open orders or has no preferred supplier.", ["draft_reorder_purchase_orders"]
        lines = [f"- **{o['order_number']}** – {o['supplier']} → {o['warehouse']}, {o['lines']} line(s), {_money(o['total'], cur)}"
                 for o in result["created"]]
        return "### Draft purchase orders created\n" + "\n".join(lines) + "\n\nReview and confirm them under **Purchasing**.", ["draft_reorder_purchase_orders"]

    if any(w in q for w in ["low stock", "reorder", "restock", "out of stock", "running low"]):
        rows = tools.low_stock()
        if not rows:
            return "Good news — no products are at or below their reorder level.", ["low_stock"]
        lines = [f"| {r['product']} | {r['warehouse']} | {float(r['quantity']):g} | {r['reorder_level']} | {float(r['on_order']):g} | {float(r['suggested_quantity']):g} | {r['supplier'] or '—'} |" for r in rows[:15]]
        need = [r for r in rows if float(r["suggested_quantity"]) > 0]
        tail = (f"{len(need)} line(s) still need ordering after counting open purchase orders. Ask me to *draft reorder purchase orders* to create them."
                if need else "Open purchase orders already cover all of these — follow up on deliveries rather than ordering more.")
        return ("### Items at or below reorder level\n| Product | Warehouse | On hand | Reorder at | On order | Suggest | Supplier |\n|---|---|---|---|---|---|---|\n"
                + "\n".join(lines) + f"\n\n{tail}"), ["low_stock"]

    if any(w in q for w in ["owe", "receivable", "overdue", "outstanding", "debtor", "collect"]):
        data = tools.receivables()
        t = data["totals"]
        top = "\n".join(f"- {c['customer']}: {_money(c['total'], cur)} ({c['invoices']} invoice(s))" for c in data["customers"][:8])
        return (f"### Receivables\n- Total outstanding: **{_money(t['total'], cur)}**\n- Not yet due: {_money(t['current'], cur)}\n"
                f"- Overdue: {_money(t['total'] - t['current'], cur)} (90+ days: {_money(t['d90_plus'], cur)})\n\n**Top debtors**\n{top or '- none'}"), ["receivables"]

    if any(w in q for w in ["best", "top", "selling", "popular"]):
        p = _period(q)
        rows = tools.top_products(period=p, limit=5)
        lines = "\n".join(f"{i}. **{r['product']}** – {float(r['quantity']):g} sold, {_money(r['revenue'], cur)} sales, {_money(r['profit'], cur)} profit"
                          for i, r in enumerate(rows, 1))
        return f"### Top products ({p})\n{lines or 'No sales in this period.'}", ["top_products"]

    if "branch" in q:
        p = _period(q)
        rows = tools.sales_by_branch(period=p)
        lines = "\n".join(f"- **{r['branch']}**: {_money(r['revenue'], cur)} sales, {_money(r['profit'], cur)} profit, {r['orders']} invoices" for r in rows)
        return f"### Sales by branch ({p})\n{lines or 'No sales in this period.'}", ["sales_by_branch"]

    if any(w in q for w in ["inventory value", "stock value", "worth", "valuation"]):
        v = tools.inventory_value()
        lines = "\n".join(f"- {r['warehouse']}: {_money(r['value'], cur)}" for r in v["by_warehouse"])
        return (f"### Inventory valuation\n- At cost: **{_money(v['total']['value'], cur)}**\n- At retail: {_money(v['total']['retail_value'], cur)}\n"
                f"- Units: {float(v['total']['units']):,.0f}\n\n**By warehouse**\n{lines}"), ["inventory_value"]

    m = re.search(r"(?:stock of|stock for|how many|quantity of)\s+(.+?)\??$", q)
    if m:
        rows = tools.product_stock(query=m.group(1).strip())
        if rows:
            lines = "\n".join(f"- {r['product']} @ {r['warehouse']}: {float(r['quantity']):g}" for r in rows)
            return f"### Stock on hand\n{lines}", ["product_stock"]

    p = _period(q)
    s = tools.sales_summary(period=p)
    k = tools.kpis()
    return (
        f"### Business snapshot ({s['period']})\n"
        f"- Net sales: **{_money(s['revenue'], cur)}** from {s['orders']} invoices (avg {_money(s['average_order_value'], cur)})\n"
        f"- Gross profit: {_money(s['gross_profit'], cur)} ({s['gross_margin_percent']}% margin)\n"
        f"- Receivables: {_money(k['receivables'], cur)} (overdue {_money(k['overdue_receivables'], cur)})\n"
        f"- Inventory value: {_money(k['inventory_value'], cur)}; {k['low_stock_count']} low-stock line(s)\n\n"
        "Try asking: *top products this month*, *who owes us money?*, *what should we reorder?*, *sales by branch*."
    ), ["sales_summary", "kpis"]
