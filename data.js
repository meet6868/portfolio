/* Project data: rendered into the Projects grid by main.js and given to the chat assistant by chat.js. */
window.PROJECTS = [
  {
    id: "agent-safety",
    cat: "llm",
    featured: true,
    title: "Selective-Checking Safety Monitor for AI Agents",
    dates: "Oct — Nov 2026",
    team: "Team of 4 · model & evaluation lead",
    summary:
      "A guardrail that sits in front of an AI agent and decides allow, ask, block or escalate for each risky action. It retrieves company policies and runs a read-only check only when a deciding fact is hidden.",
    metrics: [
      ["~85%", "fewer checks than always-check, same accuracy"],
      ["80.4%", "out-of-domain accuracy (vs 66.1%)"],
      ["87.7%", "asks for a needed check (base model 53.1%)"]
    ],
    bullets: [
      "Fine-tuned Qwen3-8B with QLoRA (4-bit NF4, LoRA r=16) on public agent-safety data plus 594 own scenario records; fit 8B training on 2× T4 GPUs with answer-only loss, model splitting and chunked KV-cache prefill.",
      "Built a hybrid BM25 + bge-base retriever with an action-tag filter: full policy coverage rose from 33% to 80% and unsafe actions let through fell from 52.4% to 39.0% without retraining.",
      "Designed the evaluation: 4 checking strategies on SHA-256-locked test and out-of-domain sets with paired bootstrap confidence intervals. Reported the main limitation openly: selective checking let more risky actions through when two checks were needed."
    ],
    tech: ["Qwen3-8B", "QLoRA", "PEFT", "BM25 + embeddings", "FastAPI", "Python"],
    links: [["Code", "https://github.com/meet6868/Agent-Risk-Monitoring"]]
  },
  {
    id: "dynamo",
    cat: "systems",
    featured: true,
    title: "Dynamo-style Distributed Key-Value Store",
    dates: "Oct — Nov 2026",
    team: "Team of 2",
    summary:
      "A fault-tolerant 5-node key-value store modelled on Amazon's Dynamo paper. It keeps 3 copies of every value and keeps working when servers fail. Runs on Azure with a public dashboard where you can kill, pause and restart nodes.",
    metrics: [
      ["0 / 31,146", "writes lost across 15 injected faults"],
      ["~730 ops/s", "at ~10 ms p50 (N=3, R=2, W=2)"],
      ["~440", "automated tests incl. multi-node chaos"]
    ],
    bullets: [
      "Built the request path: a consistent-hash ring with 32 virtual nodes per node, and a coordinator that fans each request out to 3 replicas in parallel and replies at a 2-of-3 quorum.",
      "Implemented sloppy quorum with hinted handoff so writes keep succeeding while replicas are down, plus read repair and membership-aware routing.",
      "Containerised the cluster and deployed it on Azure behind Caddy (HTTPS) with systemd auto-recovery; built the live dashboard and the benchmark tool. Teammate built storage, vector clocks, gossip and Merkle anti-entropy."
    ],
    tech: ["Python", "asyncio", "gRPC", "Protocol Buffers", "Docker", "Azure"],
    links: [
      ["Live demo", "https://dynamo-kv-demo.indiasouthcentral.cloudapp.azure.com"],
      ["Code", "https://github.com/Prateek-Tiwari10/DynamoDB"]
    ]
  },
  {
    id: "slm",
    cat: "llm",
    featured: true,
    title: "Hindi vs Nepali Language Models from Scratch",
    dates: "Aug — Oct 2026",
    team: "Solo",
    summary:
      "Two 26.4M-parameter decoder-only Transformers, written from scratch in PyTorch without built-in Transformer modules, for Hindi and low-resource Nepali. Same code and hyperparameters, so the two languages compare fairly.",
    metrics: [
      ["655M / 559M", "tokens cleaned (Hindi / Nepali)"],
      ["79.7%", "on longer 3–4 fact reasoning chains (vs 54.8%)"],
      ["37.6→12.6%", "last-layer attention sink after finetuning"]
    ],
    bullets: [
      "Built a 9-stage data pipeline over IndicCorp v2 and 28 self-crawled sites: fastText language ID plus a Hindi/Nepali discriminator that caught 470K mislabelled documents, perplexity filtering and MinHash-LSH dedup.",
      "Showed that per-token perplexity misleads across tokenizers: Hindi wins perplexity (25.7 vs 37.4) but Nepali wins bits-per-byte (0.437 vs 0.464).",
      "Finetuned on a 100K-item synthetic reasoning dataset with 5 out-of-distribution splits; analysed attention entropy, head specialisation and catastrophic forgetting."
    ],
    tech: ["PyTorch", "SentencePiece", "MinHash-LSH", "fastText", "Hugging Face"],
    links: [
      ["Models", "https://huggingface.co/meet5568/lma_models"],
      ["Datasets", "https://huggingface.co/datasets/meet5568/lma_datasets"]
    ]
  },
  {
    id: "p2p",
    cat: "systems",
    featured: true,
    title: "Peer-to-Peer Distributed File Sharing",
    dates: "Sep — Nov 2025",
    team: "C++ · Linux",
    summary:
      "A Napster-inspired file-sharing system that removes Napster's single central server and its single-source downloads: synced trackers for fault tolerance, and parallel piece-based transfer from many peers at once.",
    metrics: [
      ["~15 s", "to transfer a 3.6 GB file"],
      ["512 KB", "SHA-256-verified pieces"],
      ["10", "SYNC operations across trackers"]
    ],
    bullets: [
      "Replaced the central index with multiple trackers that broadcast 10 core SYNC operations asynchronously for fault-tolerant eventual consistency.",
      "Piece-based parallel download with round-robin seeder selection and a hardware-adaptive thread pool for concurrent peer connections.",
      "Custom protocol over raw TCP sockets with mutex-guarded shared state across concurrent connections."
    ],
    tech: ["C++", "POSIX threads", "TCP sockets", "SHA-256", "Linux"],
    links: [["Code", "https://github.com/meet6868/Peer-to-Peer-Distributed-File-Sharing-System/tree/main/2025201096_A3"]]
  },
  {
    id: "legal-rag",
    cat: "llm",
    title: "Legal RAG: Dense vs Sparse vs Re-ranked Retrieval",
    dates: "Oct — Nov 2026",
    team: "Solo",
    summary:
      "Question answering over the 88-page EU GDPR with a local Qwen2.5-3B-Instruct that gives citation-grounded answers. Compares dense, BM25 and Cross-Encoder re-ranked retrieval.",
    metrics: [
      ["5 / 5", "hard queries: right clause in Top-3 (dense 0/5, BM25 1/5)"],
      ["+0.29 s", "re-ranking cost, <1% of end-to-end time"],
      ["559", "article- and paragraph-aware chunks"]
    ],
    bullets: [
      "FAISS index of MiniLM Bi-Encoder embeddings with article-aware chunking and title prefixes.",
      "Re-ranking the Top-10 fixed keyword traps, missed exceptions and synonym gaps.",
      "Profiled latency on a laptop CPU: scoring all chunks with the Cross-Encoder would take ~16 s per query, which justifies retrieve-then-rerank."
    ],
    tech: ["sentence-transformers", "FAISS", "BM25", "Qwen2.5-3B", "Python"],
    links: [["Code", "https://github.com/meet6868/RAG_Biencoder_CrossEncoder"]]
  },
  {
    id: "narrative",
    cat: "ml",
    title: "Narrative Shift Detection with Temporal Contrastive Learning",
    dates: "Jan — May 2025",
    team: "Team of 4",
    summary:
      "A topic-agnostic NLP framework that detects how news framing changes over time, with no per-topic retraining, and points to the sentences that drive each shift.",
    metrics: [
      ["1.17M+", "articles in the corpus"],
      ["3M+", "sentence embeddings"],
      ["~60%", "F1 gain over SBERT + K-Means baselines"]
    ],
    bullets: [
      "Temporal Contrastive Learning with context-aware temporal grouping to compare framing across time windows.",
      "Sentence-level interpretability that surfaces the linguistic drivers of a detected shift.",
      "Scalable preprocessing and embedding-retrieval pipeline for semantic similarity search over a multi-million document corpus."
    ],
    tech: ["PyTorch", "Sentence-BERT", "Transformers", "Scikit-learn", "Pandas"],
    links: [["Code", "https://github.com/meet6868/Narrative-Shift-Detection"]]
  },
  {
    id: "shell",
    cat: "systems",
    title: "POSIX Shell",
    dates: "Aug — Sep 2025",
    team: "Advanced OS · IIIT-H",
    summary:
      "An interactive shell in C++ with job control, pipelines of any length, I/O redirection and signal handling, written directly on POSIX system calls.",
    metrics: [
      ["fork · exec", "foreground and background jobs in their own process groups"],
      ["N-stage", "pipes with < > >> redirection"],
      ["/proc", "process info built-in"]
    ],
    bullets: [
      "Process lifecycle with fork/execvp/waitpid; terminal control with setpgid and tcsetpgrp.",
      "Ctrl-C (SIGINT), Ctrl-Z (SIGTSTP, stopped-job tracking) and Ctrl-D handling.",
      "Built-ins without exec (cd, pwd, echo, ls -la, recursive search, pinfo), plus tab completion and history."
    ],
    tech: ["C++", "POSIX", "Linux", "GNU Readline"],
    links: [["Code", "https://github.com/meet6868/POSIX-Shell/tree/main/2025202011_A2"]]
  },
  {
    id: "isro",
    cat: "ml",
    title: "Convective Initiation Detection (ISRO SAC)",
    dates: "Dec 2023 — Mar 2024",
    team: "Research internship",
    summary:
      "Predicting where and when thunderstorms begin from INSAT-3D multi-channel satellite data, benchmarking six ML and deep learning models.",
    metrics: [
      ["~75%", "detection accuracy with LSTM"],
      ["6", "models benchmarked"],
      ["DPR", "ground truth matched by place and time"]
    ],
    bullets: [
      "Compared LightGBM, FNN, LSTM, RNN, SVM and Random Forest on time-windowed inputs.",
      "Feature engineering over multi-channel atmospheric imagery.",
      "LSTM performed best by exploiting temporal dependencies across the input window."
    ],
    tech: ["Python", "TensorFlow", "Scikit-learn", "LightGBM", "Basemap"],
    links: [["Report", "https://drive.google.com/file/d/1JeFE68Yz424H9pdILhybp4zBFCjrA68W/view?usp=sharing"]]
  },
  {
    id: "looms",
    cat: "build",
    title: "Looms Live + Client System",
    dates: "Dec 2024 — present",
    team: "Self-initiated",
    summary:
      "End-to-end monitoring for textile looms: a factory-side agent that collects machine data and a remote desktop client that shows live speed, shift and weaving metrics.",
    metrics: [
      ["OCR", "reads image-only machine dashboards"],
      ["Live", "streaming via Upstash Redis"],
      ["ESP32", "vibration and temperature sensing (in progress)"]
    ],
    bullets: [
      "Automated Selenium login and real-time extraction from legacy machine portals, with recovery support.",
      "Tesseract OCR where scraping fails; history stored in Supabase; PyQt5 GUI for live metrics.",
      "Now adding ESP32 sensor nodes for early motor-fault detection."
    ],
    tech: ["Python", "Selenium", "Tesseract", "Redis", "Supabase", "PyQt5", "ESP32"],
    links: [["Demo video", "https://drive.google.com/file/d/1AROG7z8xV5OUns2Ojip_txGH5i6jkfA9/view?usp=sharing"]]
  },
  {
    id: "alumni",
    cat: "build",
    title: "Track Alumni",
    dates: "Dec 2022 — Mar 2023",
    team: "Web platform",
    summary:
      "A platform for colleges to manage alumni LinkedIn profiles, with batch and group management, analytics dashboards and scheduled background data refresh.",
    metrics: [
      ["Celery Beat", "periodic batch processing"],
      ["Batch", "and group-wise management"],
      ["Dashboards", "alumni analytics"]
    ],
    bullets: [
      "Automated periodic profile-data extraction as asynchronous batch jobs to handle large datasets.",
      "Analytics dashboards per batch and group."
    ],
    tech: ["Django", "PostgreSQL", "Celery Beat", "Bootstrap"],
    links: []
  }
];
