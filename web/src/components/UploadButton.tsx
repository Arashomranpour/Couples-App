import { useRef, useState } from 'react';
import { uploadPhotos, type UploadOpts } from '../lib/image';
import { errMsg } from '../lib/api';

export default function UploadButton({ opts, onDone, label = '📷 Add photos' }: { opts: UploadOpts; onDone: () => void; label?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [prog, setProg] = useState<[number, number] | null>(null);
  const [msg, setMsg] = useState('');

  async function pick(files: FileList | null) {
    if (!files?.length) return;
    setMsg('');
    setProg([0, files.length]);
    try {
      const failed = await uploadPhotos(Array.from(files), opts, (d, t) => setProg([d, t]));
      if (failed) setMsg(`${failed} photo${failed > 1 ? 's' : ''} could not be uploaded.`);
    } catch (e) {
      setMsg(errMsg(e));
    }
    setProg(null);
    if (ref.current) ref.current.value = '';
    onDone();
  }

  return (
    <div>
      <input ref={ref} type="file" accept="image/*" multiple hidden onChange={(e) => pick(e.target.files)} />
      <button className="btn" disabled={!!prog} onClick={() => ref.current?.click()}>
        {prog ? `Uploading ${prog[0]} / ${prog[1]}…` : label}
      </button>
      {msg && <div className="mt-2 text-sm text-red-300">{msg}</div>}
    </div>
  );
}
