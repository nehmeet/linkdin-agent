"""Cross-encoder reranking for search results.

Uses MS MARCO cross-encoder to rerank the top-k candidates retrieved by Faiss.
"""

from typing import List
from sentence_transformers import CrossEncoder

class PostReranker:
    """Reranks retrieved posts against a query using a cross-encoder."""

    def __init__(self) -> None:
        """Initialize the cross-encoder model."""
        self.model = CrossEncoder("cross-encoder/ms-marco-MiniLM-L-6-v2")

    def rerank(self, query: str, candidates: List[str], top_k: int = 5) -> List[str]:
        """Rerank candidates and return the top_k most relevant.
        
        Args:
            query: The initial search query.
            candidates: The candidate documents retrieved by coarse search.
            top_k: The number of documents to return.
            
        Returns:
            List of strings representing the top_k most relevant posts.
        """
        if not candidates:
            return []
            
        # Format the pairs list as [query, document] for each candidate
        pairs = [[query, candidate] for candidate in candidates]
        
        # Cross encoder returns a list of float scores parallel to the pairs
        scores = self.model.predict(pairs)
        
        # Sort candidates descending by generated relevance score
        scored_candidates = sorted(zip(candidates, scores), key=lambda x: x[1], reverse=True)
        
        # Extract and return the top candidates
        return [cand for cand, _ in scored_candidates[:top_k]]

reranker = PostReranker()
