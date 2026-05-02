"""FAISS vector store for LinkedIn posts.

Handles the storage, updating, and querying of post embeddings using FAISS IndexFlatIP.
"""

import os
import pickle
from typing import List, Tuple, Optional
import faiss

from config.settings import get_faiss_paths
from memory.embedder import embedder

class PostFAISSStore:
    """Manages the Faiss index and the associated text corpus."""

    def __init__(self) -> None:
        """Initialize the store without eagerly loading the index."""
        self.index_path, self.store_path = get_faiss_paths()
        self.index: Optional[faiss.IndexFlatIP] = None
        self.posts: List[str] = []

    def build_index(self, posts: List[str]) -> None:
        """Embed posts, build the IndexFlatIP, and save to disk.
        
        Args:
            posts: List of cleaned post texts to index.
        """
        self.posts = posts
        if not posts:
            self.index = faiss.IndexFlatIP(384)
            self._save()
            return
            
        embeddings = embedder.embed(posts)
        self.index = faiss.IndexFlatIP(embeddings.shape[1])
        self.index.add(embeddings)
        self._save()

    def load_index(self) -> None:
        """Load the index and string corpus from disk if not already loaded.
        
        Raises:
            FileNotFoundError: If the index or store files do not exist.
        """
        if self.index is not None:
            return
            
        if not os.path.exists(self.index_path) or not os.path.exists(self.store_path):
            raise FileNotFoundError("FAISS index or posts store file not found. Build first.")
            
        self.index = faiss.read_index(self.index_path)
        with open(self.store_path, "rb") as f:
            self.posts = pickle.load(f)

    def _save(self) -> None:
        """Save both the FAISS index and the posts list to disk."""
        if self.index is not None:
            # Ensure parent directories exist
            os.makedirs(os.path.dirname(self.index_path), exist_ok=True)
            faiss.write_index(self.index, self.index_path)
            
            os.makedirs(os.path.dirname(self.store_path), exist_ok=True)
            with open(self.store_path, "wb") as f:
                pickle.dump(self.posts, f)

    def query(self, text: str, top_k: int = 15) -> List[Tuple[str, float]]:
        """Query the index for the most similar posts to the given text.
        
        Args:
            text: The query string.
            top_k: Number of results to return.
            
        Returns:
            List of tuples containing (post_text, similarity_score).
            
        Raises:
            ValueError: If the index contains fewer posts than top_k.
        """
        self.load_index()
        
        # Cap top_k to actual number of posts to avoid FAISS out-of-bounds errors
        top_k = min(len(self.posts), top_k)
        
        if top_k == 0:
            return []
            
        if self.index is None:
            return []
            
        query_embedding = embedder.embed([text])
        scores, indices = self.index.search(query_embedding, top_k)
        
        results = []
        for i, idx in enumerate(indices[0]):
            if idx != -1 and idx < len(self.posts):
                results.append((self.posts[idx], float(scores[0][i])))
                
        return results

    def add_post(self, text: str) -> None:
        """Add a single post to the index and save changes immediately.
        
        Args:
            text: The new post text to insert.
        """
        try:
            self.load_index()
        except FileNotFoundError:
            # If nothing exists, initialize an empty state
            self.index = faiss.IndexFlatIP(384)
            self.posts = []
            
        self.posts.append(text)
        embedding = embedder.embed([text])
        
        if self.index is None:
            self.index = faiss.IndexFlatIP(384)
            
        self.index.add(embedding)
        self._save()

    def __len__(self) -> int:
        """Return the number of posts currently in the store."""
        if self.index is None:
            try:
                self.load_index()
            except FileNotFoundError:
                return 0
        return len(self.posts)
