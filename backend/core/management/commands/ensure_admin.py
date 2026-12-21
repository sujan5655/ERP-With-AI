import os

from django.core.management.base import BaseCommand

from accounts.models import Account
from companies.models import Company


class Command(BaseCommand):
    help = "Create the first super admin from DJANGO_SUPERUSER_EMAIL / DJANGO_SUPERUSER_PASSWORD if no admin exists."

    def handle(self, *args, **options):
        email = os.getenv("DJANGO_SUPERUSER_EMAIL")
        password = os.getenv("DJANGO_SUPERUSER_PASSWORD")
        if not email or not password:
            self.stdout.write("DJANGO_SUPERUSER_EMAIL/PASSWORD not set; skipping admin creation.")
            return
        if Account.objects.filter(is_superuser=True).exists():
            self.stdout.write("A super admin already exists; nothing to do.")
            return
        Account.objects.create_superuser(
            email=email,
            first_name=os.getenv("DJANGO_SUPERUSER_FIRST_NAME", "Admin"),
            last_name=os.getenv("DJANGO_SUPERUSER_LAST_NAME", "User"),
            password=password,
            company=Company.current(),
        )
        self.stdout.write(self.style.SUCCESS(f"Super admin {email} created."))
