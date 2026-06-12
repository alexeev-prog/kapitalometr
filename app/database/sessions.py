from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.config import get_settings

settings = get_settings()

db_path = settings.database_url.replace("sqlite:///", "")
if db_path.startswith("/"):
    db_dir = Path(db_path).parent
else:
    db_dir = Path.cwd() / Path(db_path).parent
db_dir.mkdir(parents=True, exist_ok=True)

engine = create_engine(settings.database_url, echo=settings.debug)
SessionLocal = sessionmaker(bind=engine, autoflush=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
