.PHONY: install build start daily docker-build docker-daily clean

install:
	npm ci

build:
	npm run build

start:
	npm start

daily:
	npm run daily-report

docker-build:
	docker compose build

docker-daily:
	docker compose run --rm daily-report

clean:
	rm -rf dist node_modules data/memory/reports/* data/memory/daily/* logs/*.log
