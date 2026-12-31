import { useEffect, useRef, useState } from "react";

import { Button, Input } from "@/ui";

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

  useEffect(() => {
    if (!photo) {
      setPreview(undefined);

      return;
    }
    const url = URL.createObjectURL(photo);

    setPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [photo]);

  function choose(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    event.target.value = "";
    if (file) onPhoto(file);
  }

  return (
    <section className="space-y-3 rounded-card bg-[#272727] px-5 py-4">
      <h2 className="text-[24px] font-medium leading-8 text-on">Фото блюда</h2>
      <p className="text-bodySm text-on/75">
        Обнули весы с пустой тарелкой. Сними блюдо так, чтобы было видно дисплей и единицу «г».
      </p>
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
        <button className="min-h-11 text-bodySm text-accent underline" disabled={disabled} type="button" onClick={() => onPhoto(null)}>
          Убрать фото
        </button>
      )}
      <label className="block space-y-1">
        <span className="text-bodySm text-on">Комментарий к фото (необязательно)</span>
        <Input disabled={disabled} maxLength={400} placeholder="Например: жарено на масле" value={comment} onChange={(event) => onComment(event.target.value)} />
      </label>
      <p className="text-bodySm text-on/65">Миниапп не сохраняет фото. Для анализа снимок отправляется внешнему ИИ-сервису.</p>
    </section>
  );
}
