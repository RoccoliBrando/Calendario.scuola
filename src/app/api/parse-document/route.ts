import { NextRequest, NextResponse } from 'next/server'
import { writeFile, unlink, mkdir } from 'fs/promises'
import { join } from 'path'
import { tmpdir } from 'os'
import { randomBytes } from 'crypto'
import { extractText } from '@/lib/extract-text'
import { requireUser } from '@/lib/auth'
import { CATS, AUDIENCES } from '@/lib/events'

/// POST /api/parse-document -> riceve un file (PDF/DOCX/ODT/HTML/TXT),
/// estrae il testo e usa l'LLM per ottenere i campi strutturati dell'evento.
/// Ritorna: { title, num, start, end, cat, audience, desc, needsSign, timeInfo }
export async function POST(req: NextRequest) {
  const user = await requireUser(req)
  if (!user) return NextResponse.json({ error: 'Autenticazione richiesta' }, { status: 401 })

  const form = await req.formData()
  const file = form.getAll('file').find((f): f is File => f instanceof File)
  if (!file) return NextResponse.json({ error: 'Nessun file ricevuto' }, { status: 400 })

  // Salva il file temporaneamente per l'estrazione testo
  const tmpName = randomBytes(16).toString('hex') + '-' + file.name
  const tmpPath = join(tmpdir(), tmpName)
  await mkdir(tmpdir(), { recursive: true })
  await writeFile(tmpPath, Buffer.from(await file.arrayBuffer()))

  let text = ''
  try {
    text = await extractText(tmpPath, file.type || 'application/octet-stream', file.name)
  } catch (e) {
    return NextResponse.json({ error: `Estrazione testo fallita: ${(e as Error).message}` }, { status: 500 })
  } finally {
    await unlink(tmpPath).catch(() => {})
  }

  if (!text || text.trim().length < 10) {
    return NextResponse.json({ error: 'Nessun testo estraibile dal file. Potrebbe essere un\'immagine o un PDF scansionato.' }, { status: 422 })
  }

  // Tronca il testo per evitare superare il limite di token
  const truncated = text.slice(0, 8000)

  try {
    const ZAI = (await import('z-ai-web-dev-sdk')).default
    const zai = await ZAI.create()

    const systemPrompt = `Sei un assistente che analizza circolari e documenti scolastici italiani (I.T.T.S. Belluzzi da Vinci).
Estrai le informazioni per creare un evento sul calendario e rispondi ESCLUSIVAMENTE con un oggetto JSON valido, senza testo aggiuntivo o markdown.

Il JSON deve avere questi campi:
- "title": titolo breve dell'evento (es. "Convocazione Collegio Docenti" o "Esame di Maturità")
- "num": numero della circolare se presente (es. "203"), altrimenti stringa vuota
- "start": data di inizio in formato YYYY-MM-DD. Se il documento indica una scadenza o un evento futuro, usa quella data. Se non trovi una data esplicita, usa la data di oggi: ${new Date().toISOString().slice(0,10)}
- "end": data di fine in formato YYYY-MM-DD se l'evento dura più giorni, altrimenti stringa vuota
- "cat": categoria, una tra: ${CATS.join(', ')}. Scegli in base al contenuto (es. "Collegio Docenti" -> riunione, "scrutini" -> scadenza, "assemblea studenti" -> studenti, "circolare" -> circolare)
- "audience": destinatari, una tra: ${AUDIENCES.join(', ')}. Se è per docenti usa "docenti", per studenti "studenti", se generico "tutti"
- "desc": descrizione con i dettagli principali (orari, luogo, ordine del giorno, scadenze). Massimo 500 caratteri. Includi orari se presenti (es. "Ore 15:00 - Aula Magna")
- "needsSign": true se il documento richiede firma/presa visione, false altrimenti
- "timeInfo": eventuali informazioni su orario estratte (es. "15:00", "8:30-12:00"), stringa vuota se non presenti

Rispondi SOLO con il JSON, nient'altro.`

    const completion = await zai.chat.completions.create({
      messages: [
        { role: 'assistant', content: systemPrompt },
        { role: 'user', content: `Analizza questo documento scolastico ed estrai i dati per il calendario:\n\n${truncated}` }
      ],
      thinking: { type: 'disabled' }
    })

    const raw = completion.choices[0]?.message?.content || ''

    // Estrae il JSON dalla risposta (può essere racchiuso in ```json ... ```)
    let jsonStr = raw.trim()
    const jsonMatch = jsonStr.match(/```(?:json)?\s*([\s\S]*?)```/)
    if (jsonMatch) jsonStr = jsonMatch[1].trim()
    // Rimuove eventuali virgole finali
    jsonStr = jsonStr.replace(/,\s*}/g, '}').replace(/,\s*]/g, ']')

    let parsed: Record<string, unknown>
    try {
      parsed = JSON.parse(jsonStr)
    } catch {
      return NextResponse.json({ error: 'Il modello non ha restituito JSON valido', raw: raw.slice(0, 500), text: truncated.slice(0, 500) }, { status: 500 })
    }

    // Validazione e normalizzazione
    const title = typeof parsed.title === 'string' ? parsed.title.trim().slice(0, 200) : ''
    const num = typeof parsed.num === 'string' ? parsed.num.trim().slice(0, 20) : ''
    const start = typeof parsed.start === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.start) ? parsed.start : new Date().toISOString().slice(0, 10)
    const end = typeof parsed.end === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.end) ? parsed.end : ''
    const cat = CATS.includes(parsed.cat as string) ? parsed.cat as string : 'circolare'
    const audience = AUDIENCES.includes(parsed.audience as string) ? parsed.audience as string : 'tutti'
    const desc = typeof parsed.desc === 'string' ? parsed.desc.slice(0, 1500) : ''
    const needsSign = parsed.needsSign === true || parsed.needsSign === 'true'
    const timeInfo = typeof parsed.timeInfo === 'string' ? parsed.timeInfo.slice(0, 100) : ''

    return NextResponse.json({ title, num, start, end, cat, audience, desc, needsSign, timeInfo, textLength: text.length })
  } catch (e) {
    return NextResponse.json({ error: `Errore analisi AI: ${(e as Error).message}` }, { status: 500 })
  }
}
