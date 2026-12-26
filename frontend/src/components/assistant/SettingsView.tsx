/** Voice, language, saved conversations and privacy. */
import { AudioLines, History, ShieldCheck, SquarePen, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { assistantApi, type Reply } from '../../services/assistant';
import { Button, cx, Select } from '../ui/primitives';
import { Block, Choice, Fold } from './parts';
import { problemText, useSathi } from './state';
import { digits, type Pair, pick } from './words';

const VOICES: Record<string, Pair> = { asha: ['Asha', 'आशा'], bikash: ['Bikash', 'विकास'], maya: ['Maya', 'माया'], sagar: ['Sagar', 'सागर'] };

export function SettingsView() {
  const { w, lang, me, can, need, record, change, forget, read, speaker, refresh, toast, fresh, chatId, turns, setNotice, chooseLanguage } = useSathi();
  const [chats, setChats] = useState<{ id: string; at: string; title: string }[] | null>(null);
  const [sure, setSure] = useState(false);
  const voice = can('voice');
  const history = me?.history ?? false;

  const list = useCallback(() => {
    if (history) assistantApi.chats().then(setChats, () => setChats(null));
  }, [history]);
  useEffect(list, [list]);
  const guard = (work: Promise<unknown>) => void work.catch((error: unknown) => toast(problemText(error, lang)));

  const box = 'flex min-h-11 cursor-pointer items-start gap-3 text-sm';
  return (
    <div className="space-y-3">
      {turns.length > 0 && <Choice icon={SquarePen} onClick={() => setNotice('fresh')}>{w('fresh')}</Choice>}
      <Block className="space-y-3">
        <div className="flex items-center justify-between gap-3 text-sm font-medium">
          {w('language')}
          <span role="group" aria-label={w('language')} className="flex shrink-0 rounded-full border border-line p-0.5">
            {(['en', 'ne'] as const).map((item) => <button key={item} type="button" lang={item} aria-pressed={lang === item} onClick={() => chooseLanguage(item)} className={cx('min-h-10 cursor-pointer rounded-full px-3.5', lang === item ? 'bg-primary text-on-primary' : 'text-muted hover:text-fg')}>{item === 'en' ? 'English' : 'नेपाली'}</button>)}
          </span>
        </div>
        <Select label={w('sReply')} value={record.reply} onChange={(event) => change({ reply: event.target.value as Reply })} options={[{ value: 'auto', label: w('sAuto') }, { value: 'en', label: 'English' }, { value: 'ne', label: 'नेपाली' }]} />
      </Block>
      {voice ? (
        <Block title={w('sVoice')} className="space-y-3">
          <Select label={w('sVoice')} value={record.voice} onChange={(event) => change({ voice: event.target.value })} options={(me?.voices ?? []).map(({ id, kind }) => ({ value: id, label: `${pick(VOICES[id] ?? [id, id], lang)} (${w(kind === 'female' ? 'sFemale' : 'sMale')})` }))} />
          <Select label={w('sSpeed')} value={String(record.speed)} onChange={(event) => change({ speed: Number(event.target.value) })} options={[0.75, 1, 1.25, 1.5].map((speed) => ({ value: String(speed), label: `${digits(speed, lang)}×` }))} />
          <label className={box}><input type="checkbox" checked={record.auto} onChange={(event) => {
            speaker.unlock();
            change({ auto: event.target.checked });
          }} className="mt-0.5 size-5 shrink-0" />{w('sAutoRead')}</label>
          <Button variant="secondary" onClick={() => {
            speaker.unlock();
            void read('test', w('sTestText'), lang);
          }}>{w(speaker.current === 'test' && speaker.state === 'loading' ? 'preparing' : 'sTest')}</Button>
        </Block>
      ) : <Choice icon={AudioLines} locked={w('locked')} onClick={() => need('voice')}>{w('sVoice')}</Choice>}
      {can('history') || history ? (
        <Block className="space-y-3">
          <label className={box}>
            <input type="checkbox" checked={history} onChange={(event) => guard(assistantApi.setHistory(event.target.checked).then(refresh))} className="mt-0.5 size-5 shrink-0" />
            <span><strong className="block">{w('sHistory')}</strong><span className="text-muted">{w('sHistoryText')}</span></span>
          </label>
          {history && (
            <div>
              <h3 className="text-sm font-semibold">{w('sSaved')}</h3>
              {chats?.length === 0 && <p className="text-sm text-muted">{w('sNoSaved')}</p>}
              <ul>
                {chats?.map((chat) => (
                  <li key={chat.id} className="flex items-center gap-2 border-b border-line last:border-0">
                    <button type="button" className="min-h-12 min-w-0 flex-1 cursor-pointer text-left text-sm" onClick={() => guard(assistantApi.chat(chat.id).then((messages) => fresh({ id: chat.id, messages })))}>
                      <span className="block truncate font-medium">{chat.title}</span>
                      <span className="text-xs text-muted">{new Date(chat.at).toLocaleString(lang === 'ne' ? 'ne-NP-u-nu-deva' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                    </button>
                    <button type="button" className="sathi-icon text-muted" aria-label={`${w('remove')}: ${chat.title}`} onClick={() => guard(assistantApi.deleteChat(chat.id).then(() => {
                      if (chatId.current === chat.id) fresh();
                      list();
                    }))}><Trash2 className="size-4" aria-hidden /></button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Block>
      ) : <Choice icon={History} locked={w('locked')} onClick={() => need('history')}>{w('sHistory')}</Choice>}
      <Fold title={w('sPrivacy')} icon={ShieldCheck}><ul className="list-disc space-y-1.5 pl-5 text-sm">{w('sPrivacyList').split('|').map((line) => <li key={line}>{line}</li>)}</ul></Fold>
      <Fold title={w('sErase')} icon={Trash2}>
        <p className="text-sm text-muted">{w('sEraseText')}</p>
        {sure ? (
          <div className="mt-3 flex flex-wrap gap-2"><Button variant="danger" onClick={() => guard(forget().then(() => {
            setSure(false);
            setChats(null);
            toast(w('sErased'));
          }))}>{w('sErase')}</Button><Button variant="ghost" onClick={() => setSure(false)}>{w('notNow')}</Button></div>
        ) : <Button variant="danger" className="mt-3" onClick={() => setSure(true)}>{w('sErase')}</Button>}
      </Fold>
      <p className="px-1 pt-1 text-center text-xs text-muted">{me && (me.left === null || me.limit === null ? `${w(me.plan)}: ${w('unlimited')}${lang === 'ne' ? '।' : '.'}` : `${w('left6', { n: me.left, m: me.limit }).replace(/[.।]$/, '')}${lang === 'ne' ? '।' : '.'}`)} {w('sAbout')}</p>
    </div>
  );
}
