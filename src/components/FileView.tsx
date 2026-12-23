// Shows a stored document inside the page. Phones cannot show a PDF in a page, so they get a large button instead.
import { Download, ExternalLink } from 'lucide-react';

const inPage = (): boolean => window.innerWidth >= 760 && (navigator as { pdfViewerEnabled?: boolean }).pdfViewerEnabled !== false;

export function FileView({ src, name, download }: { src: string; name: string; download?: string }) {
  const image = /\.(png|jpe?g|webp|gif)$/i.test(name), pdf = /\.pdf$/i.test(name), show = image || (pdf && inPage());
  return (
    <div className="fview">
      <div className="fview-bar no-print"><span className="grow">{name}</span>
        <a className="btn sm" href={src} target="_blank" rel="noreferrer"><ExternalLink size={14} aria-hidden /> Open in full screen</a>
        <a className="btn sm" href={download || src} download={name}><Download size={14} aria-hidden /> Download</a>
      </div>
      {image ? <img src={src} alt={name} /> : show ? <iframe key={src} src={`${src}#view=FitH`} title={name} /> : <div className="empty"><a className="btn primary" href={src} target="_blank" rel="noreferrer">{pdf ? 'Open the document' : 'Open the file'}</a></div>}
    </div>
  );
}
