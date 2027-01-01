import { useEffect, useId, useRef, useState } from "react";

import { EntryInput } from "./EntryInput";

import { Button } from "@/ui";


export function MealPhotoPicker({ photo, onPhoto, comment, onComment, disabled }: {
  photo: File | null;
  onPhoto: (photo: File | null) => void;
  comment: string;
  onComment: (value: string) => void;
  disabled: boolean;
}) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string>();
  const commentId = useId();

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function choose(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    event.target.value = "";
    if (file) {
      setPreview(URL.createObjectURL(file));
      onPhoto(file);
    }
  }

  return (
    <section className="space-y-3 rounded-card bg-card px-4 py-4">
      <h2 className="text-h2 text-on">Фото блюда</h2>
      {photo && preview && (
        <img alt="Выбранное фото блюда" className="max-h-64 w-full rounded-card bg-black object-contain" src={preview} />
      )}
      <input ref={camera} hidden accept="image/*" capture="environment" type="file" onChange={choose} />
      <input ref={gallery} hidden accept="image/*" type="file" onChange={choose} />
      <div className="grid grid-cols-2 gap-2">
        <Button className="min-h-11 px-2 text-[14px]" disabled={disabled} variant="outline" onClick={() => camera.current?.click()}>
          Сделать фото
        </Button>
        <Button className="min-h-11 px-2 text-[14px]" disabled={disabled} variant="outline" onClick={() => gallery.current?.click()}>
          Из галереи
        </Button>
      </div>
      {photo && (
        <button className="min-h-11 text-bodySm text-accent underline" disabled={disabled} type="button" onClick={() => { setPreview(undefined); onPhoto(null); }}>
          Убрать фото
        </button>
      )}
      <label className="block space-y-1" htmlFor={commentId}>
        <span className="flex items-baseline justify-between gap-2 text-on">
          <span className="text-bodySm">Комментарий</span>
          <span className="text-caption text-muted">Необязательно</span>
        </span>
        <EntryInput disabled={disabled} id={commentId} maxLength={400} placeholder="Например: жарено на масле" value={comment} onChange={(event) => onComment(event.target.value)} />
      </label>
    </section>
  );
}
