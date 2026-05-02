"""Post embedder using sentence-transformers.

Provides the PostEmbedder class to encode text into L2-normalized vectors.
"""

from typing import List
import numpy as np
import torch
import faiss
from sentence_transformers import SentenceTransformer

class PostEmbedder:
    """Wraps the sentence-transformer model for encoding posts."""

    def __init__(self) -> None:
        """Initialize the model and auto-detect the optimal inference device."""
        if torch.cuda.is_available():
            self.device = "cuda"
        elif torch.backends.mps.is_available():
            self.device = "mps"
        else:
            self.device = "cpu"
            
        self.model = SentenceTransformer("all-MiniLM-L6-v2", device=self.device)

    def embed(self, texts: List[str]) -> np.ndarray:
        """Encode a list of strings into L2-normalized float32 vectors.
        
        Args:
            texts: List of input strings.
            
        Returns:
            A 2D numpy array of shape (len(texts), 384) with float32 datatype.
        """
        if not texts:
            return np.empty((0, 384), dtype=np.float32)
            
        # Encode elements to numpy format directly
        embeddings = self.model.encode(texts, convert_to_numpy=True)
        
        # Convert to float32 as FAISS expects this explicit type
        embeddings = embeddings.astype(np.float32)
        
        # Normalize in-place for Inner Product to effectively compute Cosine Similarity
        faiss.normalize_L2(embeddings)
        
        return embeddings

embedder = PostEmbedder()
