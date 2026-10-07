# Dockerfile for Backend
FROM python:3.11-slim

WORKDIR /app

# Copy requirement file
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# Copy backend python package
COPY . ./backend

EXPOSE 8000

CMD ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000"]
