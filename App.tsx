import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { DECK, MONTHS, score } from './src/gostop';
import { recognizeCards } from './src/recognize';

const AUTO_SCAN_MS = 5000;
const TYPE_COLOR = { gwang: '#d4a017', yeol: '#2e7d32', tti: '#c62828', pi: '#757575', ssangpi: '#455a64' };

// Claude downsizes anything past ~1568px anyway; resizing first keeps uploads small and under the 5 MB limit.
async function toJpegBase64(uri: string) {
  const image = await ImageManipulator.manipulate(uri, { maxWidth: 1568, maxHeight: 1568 }).renderAsync();
  const out = await image.saveAsync({ base64: true, compress: 0.7, format: SaveFormat.JPEG });
  return out.base64!;
}

export default function App() {
  return <SafeAreaProvider><Scorer /></SafeAreaProvider>;
}

function Scorer() {
  const [mode, setMode] = useState<'live' | 'photo'>('live');
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [autoScan, setAutoScan] = useState(false);
  const [busy, setBusy] = useState(false);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [cards, setCards] = useState<Set<string>>(new Set());
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [showRules, setShowRules] = useState(false);
  const busyRef = useRef(false);

  async function analyze(uri: string) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await recognizeCards(await toJpegBase64(uri));
      setCards(new Set(result.cards));
      setNotes(result.notes);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setAutoScan(false); // don't keep hammering the API after a failure
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function scanFrame() {
    if (busyRef.current || !camera.current) return;
    const pic = await camera.current.takePictureAsync({ quality: 0.6, shutterSound: false });
    if (pic) await analyze(pic.uri);
  }

  useEffect(() => {
    if (!autoScan || mode !== 'live') return;
    scanFrame();
    const t = setInterval(scanFrame, AUTO_SCAN_MS);
    return () => clearInterval(t);
  }, [autoScan, mode]);

  async function pickPhoto() {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (res.canceled) return;
    setPhotoUri(res.assets[0].uri);
    await analyze(res.assets[0].uri);
  }

  function toggleCard(id: string) {
    setCards((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  const result = score(cards);

  return (
    <SafeAreaView style={s.root}>
      <StatusBar style="light" />
      <View style={s.tabs}>
        {(['live', 'photo'] as const).map((m) => (
          <Pressable key={m} onPress={() => { setMode(m); setAutoScan(false); }}
            style={[s.tab, mode === m && s.tabOn]} accessibilityRole="tab" accessibilityState={{ selected: mode === m }}>
            <Text style={[s.tabText, mode === m && s.tabTextOn]}>{m === 'live' ? 'Live camera' : 'Upload photo'}</Text>
          </Pressable>
        ))}
      </View>

      <View style={s.viewer}>
        {mode === 'live' ? (
          permission?.granted ? (
            <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" />
          ) : (
            <Btn label="Allow camera access" onPress={requestPermission} />
          )
        ) : photoUri ? (
          <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} resizeMode="contain" />
        ) : (
          <Text style={s.hint}>Choose a photo of your captured cards</Text>
        )}
        {busy && <View style={s.busy}><ActivityIndicator color="#fff" /><Text style={s.busyText}>Reading cards…</Text></View>}
      </View>

      <View style={s.actions}>
        {mode === 'live' ? (
          <>
            <Btn label="Scan now" onPress={scanFrame} disabled={busy || !permission?.granted} />
            <Btn label={autoScan ? 'Stop auto-scan' : 'Auto-scan'} onPress={() => setAutoScan((a) => !a)}
              disabled={!permission?.granted} secondary />
          </>
        ) : (
          <Btn label={photoUri ? 'Choose another photo' : 'Choose photo'} onPress={pickPhoto} disabled={busy} />
        )}
      </View>

      <ScrollView style={s.panel} contentContainerStyle={{ paddingBottom: 40 }}>
        {!!error && <Text style={s.error}>{error}</Text>}

        <View style={s.scoreRow}>
          <Text style={s.score} accessibilityLabel={`${result.total} points`}>{result.total}</Text>
          <View style={{ flex: 1 }}>
            <Text style={s.scoreLabel}>points</Text>
            <Text style={s.small}>
              {result.counts.gwang} gwang · {result.counts.yeol} yeol · {result.counts.tti} tti · {result.counts.pi} pi
            </Text>
            <Text style={s.small}>
              {result.total >= 3 ? 'Enough to call Go or Stop (3+; 7+ in 2-player Matgo).' : 'Need 3 points to call Go/Stop (7 in 2-player).'}
            </Text>
          </View>
        </View>

        <Text style={s.h}>How this score was calculated</Text>
        {result.lines.length === 0 && <Text style={s.small}>No scoring combinations yet.</Text>}
        {result.lines.map((l, i) => (
          <View key={i} style={s.line}>
            <Text style={s.linePts}>+{l.points}</Text>
            <Text style={s.lineText}><Text style={{ fontWeight: '700' }}>{l.category}: </Text>{l.why}</Text>
          </View>
        ))}
        {result.notes.map((n, i) => <Text key={i} style={s.note}>• {n}</Text>)}
        {!!notes && <Text style={s.note}>• Camera: {notes}</Text>}

        <Text style={s.h}>Cards ({cards.size}) — tap to fix mistakes</Text>
        {MONTHS.map((month, i) => (
          <View key={month} style={s.month}>
            <Text style={s.monthName}>{month}</Text>
            <View style={s.chips}>
              {DECK.filter((c) => c.month === i + 1).map((c) => {
                const on = cards.has(c.id);
                return (
                  <Pressable key={c.id} onPress={() => toggleCard(c.id)}
                    accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${month} ${c.name}`}
                    style={[s.chip, { borderColor: TYPE_COLOR[c.type] }, on && { backgroundColor: TYPE_COLOR[c.type] }]}>
                    <Text style={[s.chipText, on && { color: '#fff' }]}>{c.name}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ))}

        <Pressable onPress={() => setShowRules((v) => !v)} accessibilityRole="button">
          <Text style={s.h}>{showRules ? '▾' : '▸'} Go-Stop scoring rules</Text>
        </Pressable>
        {showRules && <Text style={s.rules}>{RULES}</Text>}
      </ScrollView>
    </SafeAreaView>
  );
}

function Btn({ label, onPress, disabled, secondary }: { label: string; onPress: () => void; disabled?: boolean; secondary?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button"
      style={({ pressed }) => [s.btn, secondary && s.btnSecondary, (disabled || pressed) && { opacity: 0.5 }]}>
      <Text style={[s.btnText, secondary && { color: '#c62828' }]}>{label}</Text>
    </Pressable>
  );
}

const RULES = `Gwang (brights, 5 cards: Jan, Mar, Aug, Nov, Dec)
• 3 brights = 3 pts, but only 2 if one is the Dec Rain man
• 4 brights = 4 pts · all 5 = 15 pts

Yeol (animals, 9 cards)
• 5 animals = 1 pt, +1 for each extra
• Godori: the 3 birds (Feb warbler, Apr cuckoo, Aug geese) = +5
• Sep sake cup may count as an animal or as a double pi (the app picks whichever scores more)

Tti (ribbons, 10 cards)
• 5 ribbons = 1 pt, +1 for each extra
• Hongdan: red poem ribbons of Jan, Feb, Mar = +3
• Cheongdan: blue ribbons of Jun, Sep, Oct = +3
• Chodan: grass ribbons of Apr, May, Jul = +3
• The Dec ribbon belongs to no set

Pi (junk)
• 10 pi = 1 pt, +1 for each extra
• Double pi (Nov and Dec ssangpi) count as 2

Not included (depend on the opponent or the play, apply them yourself):
• Each "Go" adds +1; the 3rd Go onward doubles the score
• Pi-bak (you score pi and the opponent has very few pi, usually under 6–8 by house rule), Gwang-bak (opponent has no bright while you score brights), shaking (heundeum): each doubles
• Many house rules double the score for 7+ animals (Meong-ttarigi)`;

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#1b1b1b' },
  tabs: { flexDirection: 'row', margin: 12, backgroundColor: '#333', borderRadius: 10, padding: 3 },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
  tabOn: { backgroundColor: '#c62828' },
  tabText: { color: '#bbb', fontWeight: '600' },
  tabTextOn: { color: '#fff' },
  viewer: { height: '38%', marginHorizontal: 12, borderRadius: 12, overflow: 'hidden', backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  hint: { color: '#aaa' },
  busy: { position: 'absolute', bottom: 10, flexDirection: 'row', gap: 8, backgroundColor: '#000a', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  busyText: { color: '#fff' },
  actions: { flexDirection: 'row', gap: 10, margin: 12 },
  btn: { flex: 1, backgroundColor: '#c62828', paddingVertical: 14, borderRadius: 10, alignItems: 'center' },
  btnSecondary: { backgroundColor: '#fff' },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
  panel: { flex: 1, backgroundColor: '#faf7f2', borderTopLeftRadius: 16, borderTopRightRadius: 16, paddingHorizontal: 16 },
  error: { color: '#c62828', marginTop: 12 },
  scoreRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 12 },
  score: { fontSize: 56, fontWeight: '800', color: '#c62828', fontVariant: ['tabular-nums'] },
  scoreLabel: { fontSize: 18, fontWeight: '700' },
  small: { color: '#555', fontSize: 13, marginTop: 2 },
  h: { fontSize: 16, fontWeight: '700', marginTop: 18, marginBottom: 6 },
  line: { flexDirection: 'row', gap: 10, paddingVertical: 4 },
  linePts: { width: 34, fontWeight: '800', color: '#2e7d32', fontVariant: ['tabular-nums'] },
  lineText: { flex: 1, color: '#222' },
  note: { color: '#6d4c41', fontSize: 13, marginTop: 4 },
  month: { marginBottom: 8 },
  monthName: { fontSize: 12, color: '#777', marginBottom: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5 },
  chipText: { fontSize: 12, color: '#222' },
  rules: { color: '#333', lineHeight: 20 },
});
