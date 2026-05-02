"""LinkedIn export and pasted text parsers.

Provides functional data cleaning and deduplication for initial style learning.
No external dependencies outside stdlib allowed here to maintain modularity.
"""

import io
import csv
import re
import logging
from typing import List

logger = logging.getLogger(__name__)

MIN_CHARS = 80
MAX_CHARS = 3000

def _clean_and_deduplicate(raw_texts: List[str]) -> List[str]:
    """Common cleaning and fingerprinting pipeline.
    
    Args:
        raw_texts: List of uncleaned strings.
        
    Returns:
        List of cleaned, deduplicated strings mapping strictly to char limits.
        
    Raises:
        ValueError: If fewer than 5 valid posts remain.
    """
    valid_posts = []
    seen_fingerprints = set()
    initial_count = len(raw_texts)
    
    for text in raw_texts:
        if not text:
            continue
            
        # 1. Clean data: strip, collapse 3+ newlines to 2, collapse multiple spaces, remove zero-width
        cleaned = text.strip()
        cleaned = re.sub(r'\n{3,}', '\n\n', cleaned)
        cleaned = re.sub(r' +', ' ', cleaned)
        cleaned = cleaned.replace('\u200b', '').replace('\ufeff', '')
        
        # 2. Filter by length
        if len(cleaned) < MIN_CHARS or len(cleaned) > MAX_CHARS:
            continue
            
        # 3. Deduplicate based on first 120 chars (case-insensitive)
        fingerprint = cleaned[:120].lower()
        if fingerprint in seen_fingerprints:
            continue
            
        seen_fingerprints.add(fingerprint)
        valid_posts.append(cleaned)
        
    logger.info(f"Cleaned {initial_count} raw blocks down to {len(valid_posts)} valid posts.")
    
    if len(valid_posts) < 5:
        raise ValueError(
            f"Only {len(valid_posts)} valid posts remained after cleaning. "
            f"You must provide at least 5 posts between {MIN_CHARS} and {MAX_CHARS} characters."
        )
        
    return valid_posts

def parse_pasted_posts(raw_texts: List[str]) -> List[str]:
    """Parse directly pasted lists of LinkedIn posts.
    
    Args:
        raw_texts: A list of string posts submitted natively via the UI.
        
    Returns:
        Cleaned, deduplicated list of posts.
        
    Raises:
        ValueError: If the total valid parsed count falls below 5.
    """
    return _clean_and_deduplicate(raw_texts)


def parse_csv_export(csv_bytes: bytes) -> List[str]:
    """Fallback legacy parser supporting native CSV bytes.
    
    Detects standard column headers across various CSV software mapping defaults.
    
    Args:
        csv_bytes: Unprocessed bytes.
        
    Returns:
        Cleaned, deduplicated list of posts extracted directly from data payload.
        
    Raises:
        ValueError: If valid columns missing or less than 5 rows match criteria.
    """
    try:
        content = csv_bytes.decode('utf-8')
    except UnicodeDecodeError as e:
        raise ValueError("Provided file is not a valid UTF-8 CSV.") from e
        
    f = io.StringIO(content)
    reader = csv.DictReader(f)
    if not reader.fieldnames:
        raise ValueError("Empty or invalid CSV headers.")
    
    possible_columns = ["ShareCommentary", "Commentary", "Text", "Content", "Body"]
    matched_col = None
    for col in possible_columns:
        if col in reader.fieldnames:
            matched_col = col
            break
            
    if not matched_col:
        matched_col = max(reader.fieldnames, key=len)
        logger.warning(f"No direct match found for text column natively. Assuming longest header: {matched_col}")
        
    raw_texts = []
    for row in reader:
        raw_texts.append(row.get(matched_col, ""))
        
    return _clean_and_deduplicate(raw_texts)
