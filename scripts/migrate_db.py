"""Final migration script to fix NOT NULL constraints for LinkedIn Cookie Auth."""

import sqlite3
import os
import logging
from database.db import engine
from sqlmodel import SQLModel

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

def migrate():
    """Migrates the linkedintoken table by recreating it with relaxed constraints."""
    
    db_path = "database/agent.db"
    
    if not os.path.exists(db_path):
        logger.warning(f"Database {db_path} not found.")
        return

    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()

    try:
        logger.info("Starting table reconstruction to relax constraints...")
        
        # 0. Cleanup any previous failed migration attempts
        cursor.execute("DROP TABLE IF EXISTS linkedintoken_old")
        
        # 1. Rename existing table
        cursor.execute("ALTER TABLE linkedintoken RENAME TO linkedintoken_old")
        
        # 2. Create new table with CORRECT nullable constraints
        cursor.execute("""
            CREATE TABLE linkedintoken (
                id INTEGER PRIMARY KEY AUTOINCREMENT, 
                linkedin_id VARCHAR NOT NULL, 
                access_token VARCHAR, 
                expires_at VARCHAR, 
                li_at VARCHAR, 
                jsessionid VARCHAR, 
                auth_method VARCHAR DEFAULT 'oauth', 
                created_at VARCHAR NOT NULL
            )
        """)
        
        # 3. Handle indexing
        cursor.execute("DROP INDEX IF EXISTS ix_linkedintoken_linkedin_id")
        cursor.execute("CREATE INDEX ix_linkedintoken_linkedin_id ON linkedintoken (linkedin_id)")

        # 4. Copy data from old table
        cursor.execute("PRAGMA table_info(linkedintoken_old)")
        old_cols = [row[1] for row in cursor.fetchall()]
        
        common_cols = [c for c in old_cols if c in ['id', 'linkedin_id', 'access_token', 'expires_at', 'created_at', 'li_at', 'jsessionid', 'auth_method']]
        cols_str = ", ".join(common_cols)
        
        logger.info(f"Copying existing data for columns: {cols_str}")
        cursor.execute(f"INSERT INTO linkedintoken ({cols_str}) SELECT {cols_str} FROM linkedintoken_old")
        
        # 5. Drop old table
        cursor.execute("DROP TABLE linkedintoken_old")
        
        conn.commit()
        logger.info("Successfully migrated linkedintoken table!")
    except Exception as e:
        conn.rollback()
        logger.error(f"Migration failed: {e}")
    finally:
        conn.close()

if __name__ == "__main__":
    migrate()
