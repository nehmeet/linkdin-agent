"""Configuration settings and LLM factory for the LinkedIn Agent.

This module owns all configuration read from environment variables and
provides the get_llm() factory function.
"""

from typing import Tuple
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    """Application settings loaded from environment variables."""
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    LLM_PROVIDER: str = "gemini"
    GEMINI_API_KEY: str = ""
    GROQ_API_KEY: str = ""
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    LINKEDIN_CLIENT_ID: str = ""
    LINKEDIN_CLIENT_SECRET: str = ""
    LINKEDIN_REDIRECT_URI: str = "http://localhost:8080/callback"
    FRONTEND_URL: str = "http://localhost:3000"
    DB_PATH: str = "./database/agent.db"
    FAISS_INDEX_PATH: str = "./memory/linkedin_index.faiss"
    POSTS_STORE_PATH: str = "./memory/posts_store.pkl"
    DEMO_MODE: bool = False
    MAX_ITERATIONS: int = 8
    SCHEDULER_PORT: int = 8001
    MIN_POSTS: int = 5
    MAX_POSTS: int = 10

settings = Settings()

def get_llm():
    """Factory function returning a LangChain-compatible chat model.
    
    Returns:
        A ChatGroq or ChatOllama instance based on LLM_PROVIDER.
    """
    if settings.LLM_PROVIDER == "gemini":
        from langchain_google_genai import ChatGoogleGenerativeAI
        return ChatGoogleGenerativeAI(
            model="gemini-2.5-flash",
            temperature=0.8,
            google_api_key=settings.GEMINI_API_KEY
        )
    elif settings.LLM_PROVIDER == "groq":
        from langchain_groq import ChatGroq
        return ChatGroq(
            model="llama-3.1-70b-versatile",
            temperature=0.8,
            api_key=settings.GROQ_API_KEY
        )
    else:
        from langchain_ollama import ChatOllama
        return ChatOllama(
            model="mistral:7b-instruct",
            temperature=0.8,
            base_url=settings.OLLAMA_BASE_URL
        )

def get_faiss_paths() -> Tuple[str, str]:
    """Helper to return the paths required for FAISS indexing and storage.
    
    Returns:
        Tuple containing (FAISS_INDEX_PATH, POSTS_STORE_PATH).
    """
    return settings.FAISS_INDEX_PATH, settings.POSTS_STORE_PATH
