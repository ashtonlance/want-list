import { useEffect, useState, type ImgHTMLAttributes } from "react";
import { baseArtwork, imageCandidates } from "~/lib/images";
import { markReady, onArrive } from "./fadeIn";
import { useProgressiveSrc } from "./useProgressiveSrc";

interface CardImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "alt"> {
  src: string | null | undefined;
  /** Shown in place of the picture when there isn't one or it fails to load. */
  name: string;
  alt?: string;
  /** Another provider’s image of the same identified card, not base or placeholder artwork. */
  alternateSrc?: string;
}

/** Track failures per printing. A recycled pocket must start fresh when its card changes. */
export function CardImage(props: CardImageProps) {
  if (!props.src) return <span className="noimg">{props.name}</span>;
  return <Picture key={props.src} {...props} src={props.src} />;
}

function Picture({
  src,
  name,
  alt = "",
  className,
  preferred = src,
  alternateSrc,
  ...rest
}: CardImageProps & { src: string; preferred?: string }) {
  const [failed, setFailed] = useState<readonly string[]>([]);
  // Some thumbnails fail even though the full-size image for the same printing is available.
  const artwork = baseArtwork(src);
  const shown = [
    preferred,
    ...imageCandidates(src),
    ...(alternateSrc ? imageCandidates(alternateSrc) : []),
    artwork,
  ].find((candidate) => candidate && !failed.includes(candidate));
  useEffect(() => {
    if (shown) return;
    const retry = () => setFailed([]);
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [shown]);
  if (!shown) return <span className="noimg">{name}</span>;
  return (
    <>
      <img
        key={shown}
        {...rest}
        src={shown}
        alt={alt}
        loading={rest.loading ?? "lazy"}
        decoding={rest.decoding ?? "async"}
        className={"fade-img" + (className ? " " + className : "")}
        ref={markReady}
        onLoad={(event) => {
          onArrive(event);
          rest.onLoad?.(event);
        }}
        onError={(event) => {
          setFailed((prev) => [...prev, shown]);
          rest.onError?.(event);
        }}
      />
      {shown === artwork ? (
        <span className="base-art-label" title="Exact version not shown">
          Base art
        </span>
      ) : null}
    </>
  );
}

/** Show the thumbnail while the full-size picture loads, retaining whichever size works. */
export function HeroImage({ src, name }: { src: string; name: string }) {
  const preferred = useProgressiveSrc(src);
  return (
    <Picture key={src} src={src} preferred={preferred} name={name} alt={name + " card"} loading="eager" />
  );
}
