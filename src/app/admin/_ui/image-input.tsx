"use client";

/** File picker that refuses pictures over 10 MB before they are sent (the server would reject them less politely). */
export function ImageInput({ className }: { className?: string }) {
  return (
    <input
      type="file"
      name="image"
      accept="image/jpeg,image/png,image/webp"
      className={className}
      onChange={(e) => {
        const file = e.currentTarget.files?.[0];
        e.currentTarget.setCustomValidity(file && file.size > 10 * 1024 * 1024 ? "This picture is too big (10 MB at most). Save it smaller and try again." : "");
        e.currentTarget.reportValidity();
      }}
    />
  );
}
