# DocuChat – Chat With Your Documents

DocuChat is a full-stack Retrieval-Augmented Generation (RAG) web application that lets users upload PDF, DOCX, and TXT documents, extract and chunk their contents, generate real embeddings with Google's Gemini Embedding API (`gemini-embedding-2`), store vectors for cosine similarity search, and ask strictly grounded questions with inline source citations.

## How It Works

```
Document Upload -> Text Extraction -> Chunking -> Gemini Embeddings -> Vector Database
                                                                            |
Grounded Answer <- Gemini LLM <- Prompt + Context <- Cosine Similarity Search
```

If retrieved document passages do not pass the similarity threshold or do not contain the answer, DocuChat responds with:

> "I couldn't find sufficient information about this in your uploaded documents."

## Project Structure

```
.
├── server.ts                         # Live Express + Vite server (port 3000)
├── server/                           # Active Node.js RAG backend
│   ├── config.ts                     # Paths, limits, default RAG settings
│   ├── documentProcessor.ts          # PDF (pdfjs-dist), DOCX (mammoth), TXT extraction & chunking
│   ├── gemini.ts                     # Server-side @google/genai client (embeddings & generation)
│   ├── rag.ts                        # Indexing, semantic retrieval, grounded prompting
│   ├── routes.ts                     # REST API endpoints
│   ├── store.ts                      # Persistent document, settings & retrieval metadata store
│   └── vectorStore.ts                # Persistent cosine-similarity vector store (data/vectordb.json)
├── backend/                          # Python FastAPI + ChromaDB backend (for local Python runs)
│   └── app/
│       ├── config.py
│       ├── main.py
│       └── services/
│           ├── document_processor.py # PyMuPDF & python-docx extraction + chunking
│           ├── embeddings.py         # Gemini Embedding API client
│           ├── metadata_store.py
│           ├── rag_pipeline.py
│           └── vector_db.py          # ChromaDB persistent cosine collection
├── src/                              # React + TypeScript + Tailwind frontend
│   ├── components/                   # Reusable UI components
│   ├── pages/                        # Dashboard, My Documents, Chat, Retrieval Details, Settings, About
│   ├── services/api.ts               # Frontend REST client
│   └── types/rag.ts                  # Shared TypeScript interfaces
├── requirements.txt                  # Python dependencies
├── package.json                      # Node dependencies and scripts
└── .env.example                      # Environment variable template
```

## Running the Active Full-Stack App (Node.js + Express + Vite)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and set `GEMINI_API_KEY`.
3. Start the server (serves API and React frontend on port 3000):
   ```bash
   npm run dev
   ```
4. For production build:
   ```bash
   npm run build
   npm start
   ```

## Running the Python FastAPI + ChromaDB Backend Locally

If your environment has Python 3.10+ and `pip`:

1. Create and activate a virtual environment:
   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   ```
2. Install Python dependencies:
   ```bash
   pip install -r requirements.txt
   ```
3. Set `GEMINI_API_KEY` in `.env`.
4. Launch FastAPI from the `backend/` folder:
   ```bash
   cd backend
   uvicorn app.main:app --reload --port 8000
   ```
   Interactive API docs are available at `http://localhost:8000/docs`.

## API Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Backend health, index counts, and configuration status |
| `GET` | `/api/documents` | List uploaded documents and summary counts |
| `POST` | `/api/documents/upload` | Upload PDF, DOCX, or TXT files and optionally index them |
| `POST` | `/api/documents/:id/process` | Extract, chunk, embed, and upsert a document (no duplicates) |
| `GET` | `/api/documents/:id/chunks` | Inspect stored text chunks and metadata for a document |
| `DELETE` | `/api/documents/:id` | Delete a document file and all associated vector records |
| `POST` | `/api/ask` | Run semantic retrieval and generate a grounded Gemini answer |
| `POST` | `/api/retrieve` | Test semantic retrieval with custom Top-K and threshold |
| `GET` | `/api/retrievals` | View recent retrieval inspections |
| `GET` / `PUT` | `/api/settings` | Read or update chunk size, overlap, Top-K, threshold, and model |
