import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, m, useReducedMotion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { Button } from "@/ui";
import { easings, fadeInUp, springs } from "@/ui/motion";
import { useUser } from "@/hooks/useUser";
import { getInitData, getTgUser } from "@/lib/telegram";
import { API_URL } from "@/constants";
import logo from "@/assets/logo.png";

interface Message {
  id: number;
  role: "user" | "assistant";
  text: string;
}

type ConnectionState = "connecting" | "connected" | "reconnecting" | "disconnected";
interface ServerErrorMessage {
  type?: string;
  message?: string;
}
interface ChatProfileContext {
  age: number;
  gender: "Male" | "Female";
  height: number;
  weight: number;
  goal: "LoseWeight" | "Maintain" | "GainMuscleMass";
  physical_activity: "Low" | "Medium" | "High";
}

const CHAT_ERROR = "Не удалось получить ответ от Рафика. Попробуй ещё раз.";

export function ChatPage() {
  const tgUser = getTgUser();
  const { data, isError: profileLoadFailed } = useUser(tgUser?.id ?? -1);
  const userName = data?.name?.split(" ")[0] ?? tgUser?.first_name ?? "друг";

  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryText, setRetryText] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>("connecting");
  // The "Подключаю чат…" banner only appears after a grace period, so a fast
  // initial connect never flashes it over the interface.
  const [showConnectionBanner, setShowConnectionBanner] = useState(false);
  const [connectionAttempt, setConnectionAttempt] = useState(0);
  const listRef = useRef<HTMLDivElement | null>(null);
  const nearBottom = useRef(true);
  const reduceMotion = useReducedMotion();
  const idRef = useRef(1);
  const socketRef = useRef<WebSocket | null>(null);
  const inFlightTextRef = useRef<string | null>(null);
  const retryTextRef = useRef<string | null>(null);
  const profileContextSentRef = useRef(false);

  useEffect(() => {
    const endpoint = new URL("/api/ws/chat", API_URL || window.location.origin);

    endpoint.protocol = endpoint.protocol === "https:" ? "wss:" : "ws:";
    const initData = getInitData();
    const protocols = initData
      ? [`daily-energy-initdata.${toBase64Url(initData)}`, "daily-energy-chat"]
      : undefined;

    let disposed = false;
    let retryTimer: number | undefined;
    let bannerTimer: number | undefined;
    let retryAttempt = 0;

    const connect = () => {
      if (disposed) return;
      // Each websocket connection starts a fresh conversation on the server.
      profileContextSentRef.current = false;
      setConnectionState(retryAttempt === 0 ? "connecting" : "reconnecting");
      // A retry (unlike the first connect) means the user is stuck without
      // chat - surface the banner immediately, no grace period.
      if (retryAttempt === 0) {
        setShowConnectionBanner(false);
        window.clearTimeout(bannerTimer);
        bannerTimer = window.setTimeout(() => {
          if (!disposed && socketRef.current?.readyState !== WebSocket.OPEN) {
            setShowConnectionBanner(true);
          }
        }, 1500);
      } else {
        setShowConnectionBanner(true);
      }
      const socket = protocols
        ? new WebSocket(endpoint, protocols)
        : new WebSocket(endpoint);

      socketRef.current = socket;

      socket.onopen = () => {
        if (disposed || socketRef.current !== socket) return;
        retryAttempt = 0;
        window.clearTimeout(bannerTimer);
        setConnectionState("connected");
        setShowConnectionBanner(false);
        if (!inFlightTextRef.current && !retryTextRef.current) setError(null);
      };
      socket.onmessage = (event) => {
        if (disposed || socketRef.current !== socket) return;
        const raw = String(event.data);
        let response: ServerErrorMessage | null = null;

        try {
          const parsed = JSON.parse(raw) as ServerErrorMessage;

          if (parsed?.type === "error") response = parsed;
        } catch {
          // Successful assistant messages are plain text.
        }

        if (response) {
          setBusy(false);
          retryTextRef.current = inFlightTextRef.current;
          setRetryText(retryTextRef.current);
          inFlightTextRef.current = null;
          setError(response.message || CHAT_ERROR);

          return;
        }

        setMessages((current) => [
          ...current,
          { id: idRef.current++, role: "assistant", text: raw },
        ]);
        setBusy(false);
        retryTextRef.current = null;
        setRetryText(null);
        setError(null);
        inFlightTextRef.current = null;
      };
      socket.onclose = () => {
        if (socketRef.current === socket) socketRef.current = null;
        if (disposed) return;
        window.clearTimeout(bannerTimer);
        setBusy(false);
        setConnectionState("reconnecting");
        setShowConnectionBanner(true);
        const pendingRetry = retryTextRef.current ?? inFlightTextRef.current;

        retryTextRef.current = pendingRetry;
        setRetryText((current) => current ?? pendingRetry);
        setError("Соединение прервалось. Переподключаюсь…");
        const delay = Math.min(1000 * 2 ** retryAttempt, 10000);

        retryAttempt += 1;
        retryTimer = window.setTimeout(connect, delay);
      };
    };

    retryTimer = window.setTimeout(connect, 0);

    return () => {
      disposed = true;
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
      window.clearTimeout(bannerTimer);
      const socket = socketRef.current;

      socketRef.current = null;
      socket?.close(1000, "component unmounted");
    };
  }, [connectionAttempt]);

  useEffect(() => {
    if (nearBottom.current || messages.at(-1)?.role === "user") {
      listRef.current?.scrollTo({ top: 999999, behavior: reduceMotion ? "instant" : "smooth" });
    }
  }, [messages, retryText, busy, reduceMotion]);

  const sendText = useCallback(
    (value: string, isRetry = false) => {
      const text = value.trim();
      const socket = socketRef.current;

      if (!text || busy) return;
      if (data === undefined && !profileLoadFailed && tgUser?.id) {
        setError("Загружаю твой профиль. Попробуй отправить сообщение ещё раз через пару секунд.");

        return;
      }
      if (!socket || socket.readyState !== WebSocket.OPEN) {
        setError("Подключение восстанавливается. Сообщение можно будет отправить ещё раз.");

        return;
      }

      setError(null);
      if (!isRetry) {
        setMessages((current) => [
          ...current,
          { id: idRef.current++, role: "user", text },
        ]);
      }
      setDraft("");
      retryTextRef.current = null;
      setRetryText(null);
      setBusy(true);
      inFlightTextRef.current = text;
      try {
        const profile = !profileContextSentRef.current && data
          ? getChatProfileContext(data)
          : undefined;

        socket.send(JSON.stringify({
          type: "chat_message",
          message: text,
          ...(profile ? { profile } : {}),
        }));
        if (profile) profileContextSentRef.current = true;
      } catch {
        setBusy(false);
        retryTextRef.current = text;
        setRetryText(text);
        setError(CHAT_ERROR);
      }
    },
    [busy, data, profileLoadFailed, tgUser?.id],
  );

  const send = useCallback(() => sendText(draft), [draft, sendText]);
  const retry = useCallback(() => {
    if (retryText) sendText(retryText, true);
  }, [retryText, sendText]);
  const hasMessages = messages.length > 0;

  return (
    <div
      className="relative flex h-[calc(var(--app-viewport-height)-var(--app-safe-top)-var(--tab-bar-height))] min-h-0 flex-col overflow-hidden bg-bg"
    >
      <header className="flex min-h-16 shrink-0 items-center justify-center gap-2 px-5 py-3">
        <img alt="" aria-hidden="true" className="block h-10 w-8 shrink-0 object-contain" src={logo} />
        <h1 className="text-h2 text-on">Рафик</h1>
      </header>

      <AnimatePresence>
        {showConnectionBanner && connectionState !== "connected" && (
          <m.div
            key="connection-banner"
            animate={{ opacity: 1, y: 0, transition: { duration: 0.24, ease: easings.out } }}
            className="mx-5 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-card bg-surface px-4 py-3"
            exit={{ opacity: 0, y: -12, transition: { duration: 0.16, ease: easings.smooth } }}
            // Floating overlay below the header: never pushes or shifts the
            // chat content underneath.
            initial={{ opacity: 0, y: -12 }}
          >
            <p className="min-w-0 flex-1 text-bodySm text-on" role="status">
              {connectionState === "connecting"
                ? "Подключаю чат…"
                : connectionState === "reconnecting"
                  ? "Связь с чатом потеряна. Переподключаюсь…"
                  : "Нет соединения с чатом."}
            </p>
            <Button
              className="shrink-0 px-3 text-caption"
              onClick={() => setConnectionAttempt((attempt) => attempt + 1)}
            >
              Переподключить
            </Button>
          </m.div>
        )}
      </AnimatePresence>

      {!hasMessages && (
        <m.section
          animate="visible"
          className="mx-auto flex min-h-0 w-full flex-1 flex-col justify-center overflow-y-auto px-5 py-4"
          initial="hidden"
          variants={fadeInUp}
        >
          <h2 className="text-center text-h2 text-accent">
            Привет, {userName}!
          </h2>
          <p className="mt-2 text-center text-bodySm text-muted">
            Меня зовут Рафик. Задавай любые вопросы!
          </p>
        </m.section>
      )}

      {hasMessages && (
        <div
          ref={listRef}
          aria-live="polite"
          className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-4"
          onScroll={(event) => { const element = event.currentTarget;

 nearBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 80; }}
        >
          {messages.map((message, index) => (
            <Bubble key={message.id} index={index} message={message} />
          ))}
          <AnimatePresence>
            {busy && (
              <m.div
                key="typing"
                animate={{ opacity: 1, y: 0, scale: 1, transition: springs.soft }}
                aria-label="Рафик печатает"
                className="mr-auto flex items-center gap-2 rounded-card bg-[#303030] px-4 py-3 text-[15px] text-on/65"
                exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.12 } }} initial={{ opacity: 0, y: 10, scale: 0.97 }} role="status"
              >
                <span>Рафик печатает</span>
                <span aria-hidden="true" className="flex items-center gap-1">
                  {[0, 1, 2].map((dot) => (
                    <span
                      key={dot}
                      className="h-1.5 w-1.5 animate-bounce rounded-full bg-current"
                      style={{ animationDelay: `${dot * 140}ms` }}
                    />
                  ))}
                </span>
              </m.div>
            )}
          </AnimatePresence>
        </div>
      )}

      <AnimatePresence>
        {error && connectionState === "connected" && (
          <m.div
            key="chat-error"
            animate={{ opacity: 1, y: 0, transition: { duration: 0.24, ease: easings.out } }}
            className="mx-4 mt-3 flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-card bg-surface px-4 py-3"
            exit={{ opacity: 0, y: -12, transition: { duration: 0.16, ease: easings.smooth } }}
            initial={{ opacity: 0, y: -12 }}
          >
            <p className="text-[14px] leading-5 text-on" role="alert">
              {error}
            </p>
            {retryText && (
              <Button
                className="shrink-0 px-3 text-caption"
                disabled={busy || connectionState !== "connected"}
                onClick={retry}
              >
                Повторить
              </Button>
            )}
          </m.div>
        )}
      </AnimatePresence>

      <div className="mt-auto w-full shrink-0 px-4 py-3">
        <ChatInput
          busy={busy}
          disabled={connectionState !== "connected"}
          placeholder="Напиши сообщение…"
          value={draft}
          onChange={setDraft}
          onSend={send}
        />
      </div>
    </div>
  );
}

function Bubble({ message, index = 0 }: { message: Message; index?: number }) {
  const isUser = message.role === "user";

  return (
    <m.div
      animate={{
        opacity: 1,
        y: 0,
        scale: 1,
        // Capped cascade: the first few bubbles ripple in, the rest together.
        transition: { delay: Math.min(index, 6) * 0.04, ...springs.soft },
      }}
      className={`min-w-0 max-w-[90%] whitespace-pre-wrap break-words rounded-card px-3 py-3 text-body [overflow-wrap:anywhere] ${
        isUser ? "ml-auto bg-field text-on" : "mr-auto bg-surface text-on"
      }`}
      initial={{ opacity: 0, y: 14, scale: 0.97 }}
    >
      {isUser ? message.text : (
        <ReactMarkdown
          components={{
            p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
            ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>,
            ol: ({ children }) => <ol className="mb-2 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>,
            li: ({ children }) => <li>{children}</li>,
            h1: ({ children }) => <h1 className="mb-2 text-lg font-semibold">{children}</h1>,
            h2: ({ children }) => <h2 className="mb-2 text-base font-semibold">{children}</h2>,
            h3: ({ children }) => <h3 className="mb-2 font-semibold">{children}</h3>,
            a: ({ children, href }) => <a className="text-orange-300 underline" href={href} rel="noreferrer" target="_blank">{children}</a>,
            code: ({ children }) => <code className="rounded bg-black/30 px-1 py-0.5 font-mono text-[0.9em]">{children}</code>,
            pre: ({ children }) => <pre className="mb-2 overflow-x-auto rounded-lg bg-black/35 p-2 last:mb-0">{children}</pre>,
             blockquote: ({ children }) => <blockquote className="border-l-2 border-orange-400/70 pl-3 text-on/80">{children}</blockquote>,
             table: ({ children }) => <div className="max-w-full overflow-x-auto"><table className="border-collapse text-bodySm">{children}</table></div>,
             th: ({ children }) => <th className="border border-muted/40 p-2 text-left">{children}</th>,
             td: ({ children }) => <td className="border border-muted/40 p-2">{children}</td>,
          }}
          remarkPlugins={[remarkGfm]}
        >
          {message.text}
        </ReactMarkdown>
      )}
    </m.div>
  );
}

function ChatInput({
  value,
  onChange,
  onSend,
  disabled,
  busy,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  disabled: boolean;
  busy: boolean;
  placeholder: string;
}) {
  const handleKey = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      onSend();
    }
  };

  const canSend = value.trim().length > 0 && !disabled && !busy;

  return (
    <div className="flex items-center gap-2">
      <textarea
        aria-label="Сообщение для Рафика"
        className="h-16 min-w-0 flex-1 resize-none rounded-input bg-field px-3 py-3 text-bodySm text-on placeholder:text-muted disabled:opacity-80"
        disabled={disabled}
        placeholder={placeholder}
        rows={2}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={handleKey}
      />
      <Button
        aria-label="Отправить"
        className="h-12 w-12 shrink-0 text-h2"
        disabled={!canSend}
        onClick={onSend}
      >
        →
      </Button>
    </div>
  );
}

function toBase64Url(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";

  for (const byte of bytes) binary += String.fromCharCode(byte);

  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function getChatProfileContext(user: NonNullable<ReturnType<typeof useUser>["data"]>): ChatProfileContext {
  const birthDate = new Date(user.date_of_birth * 1000);
  const now = new Date();
  let age = now.getFullYear() - birthDate.getFullYear();
  const birthdayHasPassed =
    now.getMonth() > birthDate.getMonth() ||
    (now.getMonth() === birthDate.getMonth() && now.getDate() >= birthDate.getDate());

  if (!birthdayHasPassed) age -= 1;

  return {
    age,
    gender: user.gender,
    height: user.height,
    weight: user.weight,
    goal: user.goal,
    physical_activity: user.physical_activity,
  };
}
