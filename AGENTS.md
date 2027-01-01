# Sourcepath agent standards

- Keep the inspector and retrieval service independent. Use typed contracts at boundaries.
- Never implement retrieval, indexing, parsing, embeddings, ranking, model calls, grounded explanations, or retrieval evaluations without the owner's explicit instruction.
- Never read or write a project directory through the API. Keep services on loopback.
- Mark synthetic data visibly. Never present it as observed evidence.
- Run the documented checks for changes. Preserve existing work and avoid secrets.
