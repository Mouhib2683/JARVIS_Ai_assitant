
import { useEffect, useState, type FormEvent } from "react";
import "./App.css";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  created_at?: string;
};

type Conversation = {
  conversation_id: string;
  title: string;
  created_at: string;
  updated_at: string;
};

type HealthResponse = {
  status: string;
  version: string;
};

type ChatResponse = {
  reply?: string;
  conversation_id?: string;
  detail?: string;
};

const API_URL = "http://127.0.0.1:8000";

function App() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [message, setMessage] = useState("");
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [error, setError] = useState("");
  const [backendStatus, setBackendStatus] = useState<
    "checking" | "online" | "offline"
  >("checking");

  async function fetchConversations() {
    const response = await fetch(`${API_URL}/chat/conversations`);

    if (!response.ok) {
      throw new Error("Could not retrieve conversation history.");
    }

    const data: Conversation[] = await response.json();
    setConversations(data);
  }

  useEffect(() => {
    let active = true;

    async function initialize() {
      try {
        const response = await fetch(`${API_URL}/health`);

        if (!response.ok) {
          throw new Error("Health check failed.");
        }

        const data: HealthResponse = await response.json();

        if (data.status !== "ok") {
          throw new Error("Backend is not healthy.");
        }

        if (active) {
          setBackendStatus("online");
          await fetchConversations();
        }
      } catch {
        if (active) {
          setBackendStatus("offline");
        }
      }
    }

    void initialize();

    return () => {
      active = false;
    };
  }, []);

  async function loadConversation(id: string) {
    if (loading || historyLoading) return;

    setHistoryLoading(true);
    setError("");

    try {
      const response = await fetch(
        `${API_URL}/chat/${encodeURIComponent(id)}/messages`,
      );

      const data: ChatMessage[] | { detail?: string } =
        await response.json();

      if (!response.ok) {
        throw new Error(
          "detail" in data
            ? data.detail || "Could not load conversation."
            : "Could not load conversation.",
        );
      }

      if (!Array.isArray(data)) {
        throw new Error("Invalid conversation response.");
      }

      setMessages(data);
      setConversationId(id);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load conversation.",
      );
    } finally {
      setHistoryLoading(false);
    }
  }

  function startNewConversation() {
    if (loading || historyLoading) return;

    setConversationId(null);
    setMessages([]);
    setMessage("");
    setError("");
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const text = message.trim();

    if (!text || loading || historyLoading) return;

    setMessages((previous) => [
      ...previous,
      { role: "user", content: text },
    ]);

    setMessage("");
    setError("");
    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/chat/`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: text,
          ...(conversationId
            ? { conversation_id: conversationId }
            : {}),
        }),
      });

      const data: ChatResponse = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "The JARVIS API returned an error.");
      }

      if (!data.reply || !data.conversation_id) {
        throw new Error("The API returned an incomplete response.");
      }

      setConversationId(data.conversation_id);

      setMessages((previous) => [
        ...previous,
        { role: "assistant", content: data.reply! },
      ]);

      setBackendStatus("online");

      await fetchConversations();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not connect to the JARVIS backend.",
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="container">
      <aside className="sidebar">
        <h2>Conversations</h2>

        <button
          type="button"
          onClick={startNewConversation}
          disabled={loading || historyLoading}
        >
          + New conversation
        </button>

        <div className="conversation-list">
          {conversations.map((conversation) => (
            <button
              type="button"
              key={conversation.conversation_id}
              className={
                conversationId === conversation.conversation_id
                  ? "conversation-item active"
                  : "conversation-item"
              }
              onClick={() =>
                loadConversation(conversation.conversation_id)
              }
              disabled={loading || historyLoading}
            >
              {conversation.title || "Untitled conversation"}
            </button>
          ))}

          {conversations.length === 0 && (
            <p>No saved conversations yet.</p>
          )}
        </div>
      </aside>

      <section className="main-chat">
        <header>
          <h1>JARVIS</h1>
          <p>Your personal AI assistant</p>

          <p
            className={`status backend-status ${backendStatus}`}
            role="status"
          >
            Backend:{" "}
            {backendStatus === "checking"
              ? "Checking connection..."
              : backendStatus === "online"
                ? "Online"
                : "Offline"}
          </p>
        </header>

        <section className="chat" aria-live="polite">
          {messages.length === 0 && !historyLoading && (
            <p className="welcome">
              Good day, sir. How may I assist you?
            </p>
          )}

          {messages.map((item, index) => (
            <div
              className={`message ${item.role}`}
              key={`${item.role}-${index}`}
            >
              <strong>
                {item.role === "user" ? "You" : "JARVIS"}
              </strong>
              <p>{item.content}</p>
            </div>
          ))}

          {historyLoading && (
            <p className="status">Loading conversation...</p>
          )}

          {loading && (
            <p className="status">JARVIS is thinking...</p>
          )}

          {error && <p className="error">{error}</p>}
        </section>

        <form className="chat-form" onSubmit={sendMessage}>
          <input
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Ask JARVIS something..."
            aria-label="Message to JARVIS"
            disabled={loading || historyLoading}
          />

          <button
            type="submit"
            disabled={loading || historyLoading || !message.trim()}
          >
            Send
          </button>
        </form>
      </section>
    </main>
  );
}

export default App;
