.PHONY: run worker build-index test lint format demo python-api server all

# streamlit (old): PYTHONPATH=. streamlit run app/main.py

worker:
	PYTHONPATH=. venv/bin/uvicorn scheduler.worker:app --host 0.0.0.0 --port 8001 --reload

build-index:
	PYTHONPATH=. jupyter nbconvert --execute --to notebook --inplace kaggle/build_faiss_index.ipynb

test:
	PYTHONPATH=. pytest tests/

lint:
	ruff check .

format:
	black .

# demo (old): PYTHONPATH=. DEMO_MODE=true streamlit run app/main.py

python-api:
	PYTHONPATH=. venv/bin/uvicorn python_api.main:app --host 0.0.0.0 --port 8000 --reload

server:
	cd server && npm run dev

client:
	cd client && npm run dev

all:
	npx concurrently \
		--names "PYTHON,EXPRESS,REACT,WORKER" \
		--prefix-colors "green,blue,magenta,yellow" \
		"PYTHONPATH=. venv/bin/uvicorn python_api.main:app --port 8000 --reload" \
		"cd server && npm run dev" \
		"cd client && npm run dev" \
		"PYTHONPATH=. venv/bin/uvicorn scheduler.worker:app --port 8001"

install:
	python3 -m venv venv
	./venv/bin/pip install -r requirements.txt
	cd server && npm install
	cd client && npm install

build:
	cd client && npm run build
	echo "React built to client/dist/"

install-global:
	npm install -g nodemon concurrently
