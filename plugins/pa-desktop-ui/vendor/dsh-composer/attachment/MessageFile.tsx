// Extracted from DSH 0.2.2-rc.5 UserContent; button preserves PA download.
import { fileExtension, FileTypeIcon, fileSizeText } from '@deepseek-ai/dsh-client-ui-primitives'
import css from './MessageFile.module.css'
export function MessageFile({file,onOpen}: {file:{name:string;bytes:number};onOpen:()=>void}) {return (
              <button type="button" onClick={onOpen} aria-label={`下载 ${file.name}`} className={css.fileCard} title={file.name}>
                <FileTypeIcon path={file.name} className={css.fileIcon} />
                <span className={css.fileContent}>
                  <span className={css.fileName}>{file.name}</span>
                  <span className={css.fileMeta}>
                    {[fileExtension(file.name).toUpperCase().slice(0, 8), fileSizeText(file.bytes)]
                      .filter(Boolean).join(' ')}
                  </span>
                </span>
              </button>
)}
