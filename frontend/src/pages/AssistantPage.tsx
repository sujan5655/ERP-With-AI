import { Bot, MessageSquarePlus, Send, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";
import { useAppSelector } from "../app/hooks";
import { Badge, Button, Card, PageHeader, Spinner } from "../components/ui";
import { cn } from "../lib/cn";
import { timeAgo } from "../lib/format";
import type { Row } from "../lib/types";
import { errorMessage, useCreateMutation, useGetQuery, useRemoveMutation } from "../services/api";

const SUGGESTIONS = [
  "How are sales this month?",
  "What are our top 5 products in the last 30 days?",
  "Which items should we reorder?",
  "Who owes us money?",
  "Compare branch performance this quarter",
  "What is our inventory worth?",
];

export default function AssistantPage() {
  const user = useAppSelector((s) => s.auth.user);
  const [active, setActive] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const { data: status } = useGetQuery({ path: "ai/chat/" });
  const { data: convs } = useGetQuery({ path: "ai/conversations/" });
  const { data: conv, isFetching } = useGetQuery({ path: `ai/conversations/${active}/` }, { skip: !active });
  const [send, { isLoading }] = useCreateMutation();
  const [remove] = useRemoveMutation();
  const bottom = useRef<HTMLDivElement>(null);
  const conversations = (convs as unknown as Row[]) ?? [];
  const messages = (active && conv?.id === active ? (conv.messages as Row[]) : []) ?? [];

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, pending]);

  const ask = async (q: string) => {
    if (!q.trim() || isLoading) return;
    setPending(q);
    setInput("");
    try {
      const r = await send({ path: "ai/chat/", body: { question: q, conversation_id: active } }).unwrap();
      setActive((r.conversation as Row).id);
    } catch (e) {
      toast.error(errorMessage(e, "The assistant couldn't answer."));
      setInput(q);
    }
    setPending(null);
  };

  return (
    <div>
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            AI assistant
            <Badge tone={status?.llm_enabled ? "brand" : "gray"}>{status?.llm_enabled ? `LLM: ${status.model}` : "Built-in analytics mode"}</Badge>
          </span>
        }
        description="Ask about sales, stock, customers and suppliers. Answers are computed from live ERP data."
      />
      <div className="grid h-[calc(100vh-12rem)] min-h-[480px] grid-cols-1 gap-4 lg:grid-cols-[240px_1fr]">
        <Card className="hidden flex-col overflow-hidden lg:flex">
          <div className="border-b border-zinc-100 p-2">
            <Button variant="subtle" size="sm" className="w-full" icon={<MessageSquarePlus className="size-4" />} onClick={() => setActive(null)}>
              New chat
            </Button>
          </div>
          <ul className="flex-1 overflow-y-auto p-1.5 text-sm">
            {conversations.length === 0 && <li className="px-2 py-4 text-center text-xs text-zinc-400">No conversations yet</li>}
            {conversations.map((c) => (
              <li key={c.id} className="group relative">
                <button
                  onClick={() => setActive(c.id)}
                  className={cn("block w-full rounded-md px-2.5 py-2 pr-7 text-left", c.id === active ? "bg-brand-50 text-brand-800" : "hover:bg-zinc-50")}
                >
                  <span className="block truncate">{c.title}</span>
                  <span className="text-[11px] text-zinc-400">{timeAgo(c.updated_at)}</span>
                </button>
                <button
                  className="absolute top-2 right-1.5 hidden rounded p-1 text-zinc-400 group-hover:block hover:text-red-600"
                  onClick={async () => {
                    await remove({ path: `ai/conversations/${c.id}/` });
                    if (active === c.id) setActive(null);
                  }}
                  aria-label="Delete conversation"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </Card>
        <Card className="flex min-h-0 flex-col overflow-hidden">
          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            {!active && !pending && (
              <div className="mx-auto flex max-w-xl flex-col items-center pt-10 text-center">
                <div className="rounded-2xl bg-brand-50 p-3 text-brand-600">
                  <Sparkles className="size-7" />
                </div>
                <h2 className="mt-4 text-lg font-semibold">Hi {user?.first_name}, what would you like to know?</h2>
                <p className="mt-1 text-sm text-zinc-500">I can also draft reorder purchase orders for you — they stay as drafts until someone confirms them.</p>
                <div className="mt-6 grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
                  {SUGGESTIONS.map((s) => (
                    <button key={s} onClick={() => ask(s)} className="rounded-lg border border-zinc-200 px-3 py-2.5 text-left text-sm text-zinc-700 hover:border-brand-400 hover:bg-brand-50/40">
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {isFetching && !messages.length && <Spinner className="mx-auto" />}
            {messages.map((m) => (
              <Message key={m.id} role={m.role} content={m.content} tools={m.tools_used} />
            ))}
            {pending && (
              <>
                <Message role="USER" content={pending} />
                <div className="flex items-center gap-2 text-sm text-zinc-500">
                  <Bot className="size-5 text-brand-600" /> <Spinner className="size-4" /> Looking at your data…
                </div>
              </>
            )}
            <div ref={bottom} />
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(input);
            }}
            className="flex items-end gap-2 border-t border-zinc-100 p-3"
          >
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  ask(input);
                }
              }}
              rows={1}
              placeholder="Ask about your business…"
              className="max-h-32 min-h-10 flex-1 resize-none rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 focus:outline-none"
            />
            <Button type="submit" loading={isLoading} disabled={!input.trim()} icon={<Send className="size-4" />}>
              Send
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}

function Message({ role, content, tools }: { role: string; content: string; tools?: string[] }) {
  if (role === "USER")
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] rounded-2xl rounded-br-sm bg-brand-600 px-4 py-2 text-sm text-white">{content}</div>
      </div>
    );
  return (
    <div className="flex gap-3">
      <div className="mt-0.5 shrink-0 self-start rounded-full bg-brand-50 p-1.5 text-brand-600">
        <Bot className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="prose-erp max-w-none text-sm text-zinc-800">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
        </div>
        {tools && tools.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {tools.map((t, i) => (
              <span key={i} className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
                {t}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
