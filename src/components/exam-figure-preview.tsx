/** Renders extracted exam figures in review, e.g. <ExamFigurePreview images={figures} />. */
export function ExamFigurePreview({ images }: { images: readonly { mimetype: string; base64: string }[] }) {
  if (images.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {images.map((image, index) => (
        <img key={index} src={`data:${image.mimetype};base64,${image.base64}`}
          alt="Figura da questão" className="max-h-48 max-w-full rounded border bg-white object-contain" />
      ))}
    </div>
  );
}
