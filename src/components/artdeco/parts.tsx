import { Fragment } from "react";

import { Link } from "@/i18n/navigation";
import { getSizes, imageUrl, plain, type Building, type Figure, type TextBlock } from "@/lib/artDeco";

/** "*title*" in the content files is set in italics. */
export function Rich({ children }: { children: string }) {
  return (
    <>
      {children.split("*").map((s, i) => (i % 2 ? <i key={i}>{s}</i> : <Fragment key={i}>{s}</Fragment>))}
    </>
  );
}

export function Img({ name, alt, eager, style }: { name: string; alt: string; eager?: boolean; style?: React.CSSProperties }) {
  const [w, h] = getSizes()[name];
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={imageUrl(name)} width={w} height={h} alt={alt} loading={eager ? "eager" : "lazy"} style={style} />
  );
}

const creditText = (f: Figure) => (f.credit ? ` Photo ${f.credit.who}, ${f.credit.licence}.` : "");

export function Fig({ f, eager, tall = 680 }: { f: Figure; eager?: boolean; tall?: number }) {
  const [w, h] = getSizes()[f.img];
  const ar = w / h;
  return (
    <figure style={{ flex: `${ar.toFixed(3)} 1 0`, maxWidth: Math.round(ar * tall) }}>
      <a href={imageUrl(f.img)} data-zoom="" data-cap={plain(f.cap) + creditText(f)}>
        <Img name={f.img} alt={plain(f.cap)} eager={eager} />
      </a>
      <figcaption>
        <Rich>{f.cap}</Rich>
        {f.credit && (
          <>
            {" "}
            Photo <a href={f.credit.url}>{f.credit.who}</a>, <a href={f.credit.licenceUrl}>{f.credit.licence}</a>.
          </>
        )}
      </figcaption>
    </figure>
  );
}

const isFigure = (x: Figure | TextBlock): x is Figure => "img" in x;

export function Rows({ rows }: { rows: Building["rows"] }) {
  return (
    <>
      {rows.map((row, i) => (
        <div key={i} className="ad-row">
          {row.map((x, j) =>
            isFigure(x) ? (
              <Fig key={j} f={x} />
            ) : (
              <div key={j} className="ad-tx">
                {x.h && <h3>{x.h}</h3>}
                {x.p.map((p) => (
                  <p key={p}>
                    <Rich>{p}</Rich>
                  </p>
                ))}
              </div>
            ),
          )}
        </div>
      ))}
    </>
  );
}

// Roof lines of the street.
const SHAPES = [
  "polygon(0 9%,16% 9%,16% 5%,30% 5%,30% 0,70% 0,70% 5%,84% 5%,84% 9%,100% 9%,100% 100%,0 100%)",
  "polygon(0 6%,12% 6%,12% 0,88% 0,88% 6%,100% 6%,100% 100%,0 100%)",
  "polygon(0 8%,10% 8%,10% 4%,24% 4%,24% 0,56% 0,56% 4%,78% 4%,78% 9%,100% 9%,100% 100%,0 100%)",
  "polygon(0 10%,10% 6%,28% 2%,50% 0,72% 2%,90% 6%,100% 10%,100% 100%,0 100%)",
];

export function Street({ buildings }: { buildings: Building[] }) {
  return (
    <div className="ad-street">
      {buildings.map((b) => (
        <Link key={b.slug} href={`/art-deco/${b.slug}`} className="ad-bay" style={{ flexGrow: b.sky.grow }}>
          <span className="ad-tw" style={{ height: b.sky.height, clipPath: SHAPES[b.sky.shape] }}>
            <Img name={b.sky.img} alt="" eager style={{ objectPosition: b.sky.pos }} />
          </span>
          <span className="ad-lb">
            <b>{b.name}</b>
            <span>{b.architect}</span>
            <span>{b.years}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}
