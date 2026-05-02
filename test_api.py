import time
import requests

EXPRESS_URL = "http://localhost:5001"

def test():
    print("Testing Webhook Auth...")
    res = requests.post(f"{EXPRESS_URL}/api/auth/webhook", json={"webhook_url": "https://hook.eu1.make.com/dummy"})
    print(f"Auth Response: {res.json()}")
    assert res.status_code == 200

    print("Testing Auth Status...")
    res = requests.get(f"{EXPRESS_URL}/api/auth/status")
    print(f"Status Response: {res.json()}")
    assert res.json().get("connected") is True

    print("Testing Agent Start...")
    res = requests.post(f"{EXPRESS_URL}/api/agent/start", json={
        "user_idea": "Test idea about the future of AI in software testing."
    })
    data = res.json()
    print(f"Start Response: {data}")
    assert res.status_code == 200
    thread_id = data["thread_id"]

    print(f"Polling state for thread {thread_id}...")
    for _ in range(15):
        time.sleep(2)
        res = requests.get(f"{EXPRESS_URL}/api/agent/state/{thread_id}")
        state = res.json()
        print(f"Current Status: {state.get('status')}")
        if state.get("status") == "awaiting_feedback":
            print(f"Success! Got {len(state.get('drafts', []))} drafts.")
            break
        elif state.get("status") == "error":
            print(f"Error encountered: {state.get('error_message')}")
            break

if __name__ == "__main__":
    test()
