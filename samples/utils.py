"""
Plume AI Assistant - Python Utilities
"""

from typing import List, Dict, Optional, Any
from datetime import datetime
import json


class MemoryEntry:
    """Represents a memory entry for user context."""
    
    def __init__(self, content: str, entry_type: str, importance: int = 5):
        self.id = str(hash(f"{content}{datetime.now()}"))
        self.content = content
        self.type = entry_type  # fact, preference, instruction, context
        self.importance = min(max(importance, 1), 10)
        self.created_at = datetime.now()
    
    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "content": self.content,
            "type": self.type,
            "importance": self.importance,
            "created_at": self.created_at.isoformat()
        }


class MemoryManager:
    """Manages user memory and context."""
    
    def __init__(self):
        self.entries: List[MemoryEntry] = []
    
    def add(self, content: str, entry_type: str, importance: int = 5) -> MemoryEntry:
        entry = MemoryEntry(content, entry_type, importance)
        self.entries.append(entry)
        return entry
    
    def search(self, query: str) -> List[MemoryEntry]:
        return [e for e in self.entries if query.lower() in e.content.lower()]
    
    def get_by_type(self, entry_type: str) -> List[MemoryEntry]:
        return [e for e in self.entries if e.type == entry_type]
    
    def get_context(self) -> str:
        if not self.entries:
            return ""
        
        sorted_entries = sorted(self.entries, key=lambda e: e.importance, reverse=True)
        return "\n".join([f"- {e.content}" for e in sorted_entries[:10]])
    
    def clear(self):
        self.entries.clear()


def format_code(code: str, language: str = "python") -> str:
    """Format code with syntax highlighting markers."""
    return f"```{language}\n{code}\n```"


def extract_text_from_pdf(file_path: str) -> str:
    """Extract text from PDF file (requires PyPDF2)."""
    try:
        import PyPDF2
        with open(file_path, 'rb') as file:
            reader = PyPDF2.PdfReader(file)
            text = ""
            for page in reader.pages:
                text += page.extract_text() + "\n"
            return text
    except ImportError:
        return "PyPDF2 not installed. Run: pip install PyPDF2"


def parse_csv(file_path: str) -> List[Dict[str, str]]:
    """Parse CSV file into list of dictionaries."""
    import csv
    with open(file_path, 'r') as file:
        reader = csv.DictReader(file)
        return list(reader)


if __name__ == "__main__":
    # Example usage
    memory = MemoryManager()
    memory.add("Saad is a friend", "fact", 7)
    memory.add("Prefers TypeScript", "preference", 6)
    memory.add("Project uses React", "context", 5)
    
    print("Memory Context:")
    print(memory.get_context())
