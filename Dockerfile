FROM python:3.12-slim

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY pyproject.toml LICENSE README.md run.py ./
COPY configs/ ./configs/
COPY protocol/ ./protocol/
COPY docs/ ./docs/
COPY data/ ./data/
COPY src/ ./src/
COPY reports/ ./reports/
COPY frontend/dist/ ./frontend/dist/

ENV PYTHONPATH=/app/src
ENV PORT=8000
EXPOSE 8000
CMD ["python", "-m", "uvicorn", "taillens.api:app", "--host", "0.0.0.0", "--port", "8000"]
