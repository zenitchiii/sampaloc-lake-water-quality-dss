import Image from "next/image";
import { photo } from "../../lib/landing-content";

export default function PhotoBanner() {
  return (
    <figure className="lake-photo rv">
      <div className="lake-photo-frame">
        <Image
          src={photo.src}
          width={4416}
          height={1472}
          sizes="(max-width: 860px) 100vw, 1200px"
          alt={photo.alt}
        />
        <div className="photo-caption">
          <strong>{photo.title}</strong>
        </div>
      </div>
      <figcaption>
        <a href={photo.photoHref} target="_blank" rel="noopener noreferrer">
          {photo.credit[0]}
        </a>{" "}
        ·{" "}
        <a href={photo.licenseHref} target="_blank" rel="noopener noreferrer">
          {photo.credit[1]}
        </a>{" "}
        · {photo.credit[2]}
      </figcaption>
    </figure>
  );
}
