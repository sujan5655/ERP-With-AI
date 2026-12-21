# Convenience commands. Run `make help`.
.PHONY: help up down logs seed backup test dev-db dev-backend dev-frontend

help:
	@grep -E '^[a-z-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  %-14s %s\n", $$1, $$2}'

up: ## Build and start the production stack
	docker compose up -d --build

down: ## Stop the stack
	docker compose down

logs: ## Follow backend, worker and beat logs
	docker compose logs -f backend worker beat

seed: ## Load the demo dataset (wipes business data!)
	docker compose exec backend python manage.py seed_demo --reset

backup: ## Dump the database to ./backups
	mkdir -p backups
	docker compose exec -T db sh -c 'pg_dump -U $$POSTGRES_USER $$POSTGRES_DB' | gzip > backups/erp_$$(date +%Y%m%d_%H%M).sql.gz

test: ## Run backend tests
	cd backend && python manage.py test tests

dev-db: ## Start Postgres + Redis for local development
	docker compose -f docker-compose.dev.yml up -d

dev-backend: ## Run Django locally (expects backend/.env)
	cd backend && python manage.py migrate && python manage.py runserver

dev-frontend: ## Run Vite locally
	cd frontend && npm run dev
