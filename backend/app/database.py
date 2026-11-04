import os
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

DATABASE_URL = os.getenv("DATABASE_URL", "mysql+pymysql://nocaute:nocaute@db:3306/nocaute")
# Força utf8mb4 para preservar corretamente nomes, endereços e demais textos com acentuação.
engine = create_engine(
    DATABASE_URL, pool_pre_ping=True, pool_recycle=280, future=True,
    connect_args={"charset": "utf8mb4"}
)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)
Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
