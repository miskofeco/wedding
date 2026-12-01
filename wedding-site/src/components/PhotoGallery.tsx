"use client";

import Image from "next/image";
import { useId, useRef, useState, type MouseEvent } from "react";
import type { Photo } from "@/content/types";

const iconPaths = {
  expand: "M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5",
  close: "m6 6 12 12M18 6 6 18",
  previous: "m14 6-6 6 6 6",
  next: "m10 6 6 6-6 6",
};

function GalleryIcon({ name }: { name: keyof typeof iconPaths }) {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={iconPaths[name]} />
    </svg>
  );
}

function FullPhoto({ photo }: { photo: Photo }) {
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  return (
    <div className="photo-viewer__stage">
      <Image
        src={photo.src}
        alt={photo.alt}
        unoptimized
        loading="eager"
        data-ready={status === "ready"}
        onLoad={() => setStatus("ready")}
        onError={() => setStatus("error")}
      />
      {status !== "ready" && (
        <p role="status">{status === "error" ? "Fotku sa nepodarilo načítať. Skúste otvoriť originál." : "Načítava sa fotka…"}</p>
      )}
    </div>
  );
}

export function PhotoGallery({ photos }: { photos: Photo[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLAnchorElement>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const titleId = useId();
  const current = activeIndex === null ? null : photos[activeIndex];

  function openPhoto(event: MouseEvent<HTMLAnchorElement>, index: number) {
    const viewer = dialog.current;
    if (!viewer || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    opener.current = event.currentTarget;
    setActiveIndex(index);
    viewer.showModal();
  }

  function step(direction: number) {
    setActiveIndex((index) => index === null ? null : (index + direction + photos.length) % photos.length);
  }

  return (
    <div className="photo-gallery rv rv--fade">
      <ul className="photo-gallery__grid" role="list">
        {photos.map((photo, index) => (
          <li key={photo.src.src}>
            <a className="photo-gallery__print" href={photo.src.src} aria-haspopup="dialog" onClick={(event) => openPhoto(event, index)}>
              <span className="photo-gallery__frame">
                <Image
                  src={photo.src}
                  alt={photo.alt}
                  fill
                  placeholder="blur"
                  sizes={index === 0
                    ? "(max-width: 680px) 46vw, (max-width: 1200px) 28vw, 340px"
                    : "(max-width: 680px) 23vw, (max-width: 1200px) 17vw, 200px"}
                  quality={80}
                  style={{ objectPosition: photo.position }}
                />
              </span>
              <span className="photo-gallery__expand"><GalleryIcon name="expand" /></span>
            </a>
          </li>
        ))}
      </ul>
      <p className="photo-gallery__hint">Kliknutím alebo ťuknutím fotku zväčšíte.</p>

      <dialog
        className="photo-viewer"
        aria-labelledby={titleId}
        ref={dialog}
        onClose={() => {
          setActiveIndex(null);
          opener.current?.focus({ preventScroll: true });
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            step(event.key === "ArrowLeft" ? -1 : 1);
          }
        }}
      >
        <header className="photo-viewer__head">
          <h3 id={titleId}>Naše fotografie</h3>
          <button type="button" className="photo-viewer__control" aria-label="Zavrieť prehliadač fotiek" onClick={() => dialog.current?.close()}>
            <GalleryIcon name="close" />
          </button>
        </header>
        {current && <FullPhoto key={current.src.src} photo={current} />}
        <footer className="photo-viewer__footer">
          <div className="photo-viewer__navigation">
            <button type="button" className="photo-viewer__control" aria-label="Predchádzajúca fotka" onClick={() => step(-1)}>
              <GalleryIcon name="previous" />
            </button>
            <p className="photo-viewer__count" aria-live="polite" aria-atomic="true">
              {activeIndex === null ? "" : `${activeIndex + 1} / ${photos.length}`}
              <span className="sr-only">{current && `, ${current.caption ?? current.alt}`}</span>
            </p>
            <button type="button" className="photo-viewer__control" aria-label="Nasledujúca fotka" onClick={() => step(1)}>
              <GalleryIcon name="next" />
            </button>
          </div>
          {current && (
            <a className="photo-viewer__original" href={current.src.src} target="_blank" rel="noopener" aria-label="Otvoriť originál v novej karte">
              Originál
            </a>
          )}
        </footer>
      </dialog>
    </div>
  );
}
