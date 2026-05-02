from config.settings import get_llm
from config.prompts import GENERATION_SYSTEM_PROMPT, GENERATION_USER_TEMPLATE, DRAFT_SEPARATOR
from langchain_core.messages import SystemMessage, HumanMessage

def run():
    llm = get_llm()
    user_message = GENERATION_USER_TEMPLATE.format(
        style_summary="Conversational, first-person tone with crisp, scannable structure. Use short paragraphs, numbered takeaways, and a clear call-to-action.",
        retrieved_posts_formatted="[1]: Example post...",
        user_idea="Write a short, engaging LinkedIn post about how AI is changing software development. Focus on how developers are becoming more like 'directors' rather than just 'coders'. Keep it under 150 words, use a friendly professional tone, and add a question at the end to spark discussion.",
        draft_number_instructions=f"Output EXACTLY 3 drafts separated by {DRAFT_SEPARATOR}."
    )
    
    messages = [
        SystemMessage(content=GENERATION_SYSTEM_PROMPT),
        HumanMessage(content=user_message)
    ]
    
    print("Invoking LLM...")
    response = llm.invoke(messages)
    content = response.content.strip()
    print("================== RAW OUTPUT ==================")
    print(content)
    print("=================================================")
    
    import re
    raw_drafts = [d.strip() for d in re.split(r'===DRAFT_SEPARATOR===|\n-{3,}\n|\n={3,}\n', content) if d.strip()]
    drafts = [d for d in raw_drafts if len(d) > 40]
    
    print(f"Extracted {len(drafts)} drafts:")
    for i, d in enumerate(drafts):
        print(f"\nDraft {i+1}:")
        print(d)

if __name__ == "__main__":
    run()
