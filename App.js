import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';

const STORAGE_KEY = '@diario-de-campo/registros-v1';
const COLORS = {
  ink: '#17352E', muted: '#6D7C75', paper: '#F5F6EF', white: '#FFFFFF',
  green: '#1C634F', lime: '#D8EE92', line: '#E3E7DC', red: '#A33D36',
};

function Button({ title, onPress, secondary = false, danger = false, disabled = false }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.button,
        secondary && styles.buttonSecondary,
        danger && styles.buttonDanger,
        disabled && styles.buttonDisabled,
        pressed && !disabled && styles.buttonPressed,
      ]}
    >
      <Text style={[styles.buttonText, secondary && styles.buttonSecondaryText, danger && styles.buttonDangerText]}>{title}</Text>
    </Pressable>
  );
}

function Heading({ degrees, direction }) {
  return (
    <View style={styles.compassCard}>
      <View style={styles.compassFace}>
        <Text style={[styles.compassNeedle, { transform: [{ rotate: `${degrees ?? 0}deg` }] }]}>▲</Text>
        <View style={styles.compassCenter} />
        <Text style={styles.compassN}>N</Text>
      </View>
      <View style={styles.headingReadout}>
        <Text style={styles.kicker}>BÚSSOLA AO VIVO</Text>
        {degrees == null ? (
          <Text style={styles.headingUnavailable}>Sensor indisponível</Text>
        ) : (
          <Text style={styles.headingNumber}>{Math.round(degrees)}° <Text style={styles.headingDirection}>{direction}</Text></Text>
        )}
        <Text style={styles.mutedSmall}>Aponte o topo do celular para o local observado.</Text>
      </View>
    </View>
  );
}

function directionFor(degrees) {
  if (degrees == null) return '—';
  return ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(degrees / 45) % 8];
}

function dateLabel(seconds) {
  return new Date(seconds * 1000).toLocaleString('pt-BR', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

async function keepWebPhoto(uri) {
  const response = await fetch(uri);
  const image = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Não foi possível guardar a imagem no navegador.'));
    reader.readAsDataURL(image);
  });
}

function showPermissionHelp({ title, body, onContinue }) {
  Alert.alert(title, body, [
    { text: 'Agora não', style: 'cancel' },
    { text: 'Continuar', onPress: onContinue },
  ], { cancelable: false });
}

export default function App({ page = 'list', recordId = null }) {
  const router = useRouter();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [photoUri, setPhotoUri] = useState(null);
  const [photoOrigin, setPhotoOrigin] = useState(null);
  const [photoHeading, setPhotoHeading] = useState(null);
  const [title, setTitle] = useState('');
  const [heading, setHeading] = useState(null);
  const [headingError, setHeadingError] = useState(false);
  const [saving, setSaving] = useState(false);

  const screen = page;
  const selected = useMemo(() => records.find((record) => record.id === recordId), [records, recordId]);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((value) => {
        if (active && value) setRecords(JSON.parse(value));
      })
      .catch(() => Alert.alert('Não foi possível abrir os registros', 'O armazenamento local está indisponível.'))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (screen !== 'new') return undefined;
    let active = true;
    let subscription;
    Location.watchHeadingAsync((result) => {
      if (!active) return;
      const value = result.trueHeading >= 0 ? result.trueHeading : result.magHeading;
      setHeading(Number.isFinite(value) ? value : null);
    }).then((watcher) => {
      if (active) subscription = watcher;
      else watcher.remove();
    }).catch(() => setHeadingError(true));
    return () => {
      active = false;
      subscription?.remove();
    };
  }, [screen]);

  async function persist(nextRecords) {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(nextRecords));
    setRecords(nextRecords);
  }

  function openSettingsPrompt(permissionName) {
    const web = Platform.OS === 'web';
    Alert.alert(
      'Permissão necessária',
      web
        ? `O navegador bloqueou o acesso a ${permissionName}. Abra as permissões do site no menu do navegador e permita o acesso.`
        : `O Diário de Campo precisa de acesso a ${permissionName} para registrar a ocorrência. Você pode liberar o acesso nas configurações do aparelho.`,
      [
        { text: web ? 'Entendi' : 'Fechar', style: 'cancel' },
        ...(!web ? [{ text: 'Abrir configurações', onPress: () => Linking.openSettings() }] : []),
      ],
    );
  }

  async function choosePhoto(source) {
    const camera = source === 'camera';
    const explained = await new Promise((resolve) => {
      Alert.alert(
        camera ? 'Usar a câmera?' : 'Acessar a galeria?',
        camera
          ? 'A câmera será usada para fotografar a ocorrência e criar uma prévia antes de salvar.'
          : 'A galeria será usada para selecionar uma foto existente para a ocorrência.',
        [
          { text: 'Agora não', style: 'cancel', onPress: () => resolve(false) },
          { text: 'Continuar', onPress: () => resolve(true) },
        ],
        { cancelable: false },
      );
    });
    if (!explained) return;
    try {
      if (Platform.OS !== 'web') {
        const permission = camera
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted && permission.accessPrivileges !== 'limited') {
          openSettingsPrompt(camera ? 'a câmera' : 'a galeria de fotos');
          return;
        }
      }
      const result = camera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8, allowsEditing: false })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsEditing: false });
      if (!result.canceled && result.assets?.[0]?.uri) {
        setPhotoUri(result.assets[0].uri);
        setPhotoOrigin(source);
        setPhotoHeading(source === 'camera' ? heading : null);
      }
    } catch {
      Alert.alert('Não foi possível abrir a imagem', 'Tente novamente ou escolha outra foto.');
    }
  }

  async function captureLocation() {
    const granted = await new Promise((resolve) => showPermissionHelp({
      title: 'Usar sua localização?',
      body: 'O local e a precisão do GPS serão salvos junto com a ocorrência. A localização só é consultada quando você toca em Salvar.',
      onContinue: async () => {
        try {
          const permission = await Location.requestForegroundPermissionsAsync();
          if (permission.status !== 'granted') {
            openSettingsPrompt('a localização');
            resolve(null);
            return;
          }
          resolve(true);
        } catch {
          openSettingsPrompt('a localização');
          resolve(null);
        }
      },
    }));
    if (!granted) return null;
    try {
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const { latitude, longitude, accuracy } = position.coords;
      return { latitude, longitude, precisao: accuracy ?? null };
    } catch {
      Alert.alert('Localização indisponível', 'O registro será salvo sem coordenadas. Verifique o GPS e tente novamente se precisar do local.');
      return { latitude: null, longitude: null, precisao: null };
    }
  }

  async function saveRecord() {
    if (!photoUri) {
      Alert.alert('Escolha uma foto', 'Use a câmera ou selecione uma imagem da galeria antes de salvar.');
      return;
    }
    setSaving(true);
    try {
      const id = String(Date.now());
      let savedPhoto = photoUri;
      if (Platform.OS === 'web') {
        savedPhoto = await keepWebPhoto(photoUri);
      } else {
        const directory = `${FileSystem.documentDirectory}fotos/`;
        await FileSystem.makeDirectoryAsync(directory, { intermediates: true }).catch(() => {});
        const extension = photoUri.split('.').pop()?.split('?')[0] || 'jpg';
        savedPhoto = `${directory}${id}.${extension}`;
        await FileSystem.copyAsync({ from: photoUri, to: savedPhoto });
      }
      const location = await captureLocation();
      if (location === null) {
        if (Platform.OS !== 'web') await FileSystem.deleteAsync(savedPhoto, { idempotent: true });
        setSaving(false);
        return;
      }
      const now = Math.floor(Date.now() / 1000);
      const record = {
        id,
        titulo: title.trim() || 'Registro sem título',
        foto: savedPhoto,
        origem: photoOrigin,
        criado_em: now,
        latitude: location.latitude,
        longitude: location.longitude,
        precisao: location.precisao,
        rumo: photoOrigin === 'camera' ? photoHeading : heading,
      };
      await persist([record, ...records]);
      setPhotoUri(null);
      setPhotoOrigin(null);
      setPhotoHeading(null);
      setTitle('');
      router.replace('/');
    } catch {
      Alert.alert('Não foi possível salvar', 'Confira o espaço disponível no aparelho e tente novamente.');
    } finally {
      setSaving(false);
    }
  }

  function startNew() {
    setPhotoUri(null);
    setPhotoOrigin(null);
    setPhotoHeading(null);
    setTitle('');
    router.push('/new');
  }

  function deleteRecord(record) {
    Alert.alert('Excluir registro?', 'A foto e os dados deste registro serão removidos do aparelho.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Excluir', style: 'destructive', onPress: async () => {
          try {
            const next = records.filter((item) => item.id !== record.id);
            await persist(next);
            if (Platform.OS !== 'web') await FileSystem.deleteAsync(record.foto, { idempotent: true }).catch(() => {});
            router.replace('/');
          } catch {
            Alert.alert('Não foi possível excluir', 'Tente novamente.');
          }
        },
      },
    ]);
  }

  function openMap(record) {
    const url = `https://www.google.com/maps/search/?api=1&query=${record.latitude},${record.longitude}`;
    Linking.openURL(url).catch(() => Alert.alert('Mapa indisponível', 'Não foi possível abrir o mapa neste aparelho.'));
  }

  const topBar = (backLabel = 'Diário de campo') => (
    <View style={styles.topBar}>
      {screen !== 'list' && <Pressable onPress={() => router.back()}><Text style={styles.backText}>‹  Voltar</Text></Pressable>}
      <Text style={styles.topBrand}>{backLabel}</Text>
      <Text style={styles.topMark}>DC</Text>
    </View>
  );

  if (loading) {
    return <View style={styles.loading}><ActivityIndicator size="large" color={COLORS.green} /><Text style={styles.muted}>Abrindo seu diário…</Text></View>;
  }

  return (
    <View style={styles.app}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.paper} />
      {screen === 'list' && (
        <>
          {topBar()}
          <ScrollView contentContainerStyle={styles.page}>
            <Text style={styles.eyebrow}>OBSERVAÇÃO DE CAMPO</Text>
            <Text style={styles.pageTitle}>Seu diário,{`\n`}em cada detalhe.</Text>
            <Text style={styles.intro}>Registre o que encontrou. A foto, o lugar e o rumo ficam guardados no aparelho.</Text>
            <Button title="＋  Novo registro" onPress={startNew} />
            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>Registros</Text>
              <Text style={styles.count}>{records.length} {records.length === 1 ? 'item' : 'itens'}</Text>
            </View>
            {records.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyIcon}>⌖</Text>
                <Text style={styles.emptyTitle}>Seu diário começa aqui</Text>
                <Text style={styles.muted}>Toque em “Novo registro” para fotografar uma observação ou escolher uma imagem da galeria.</Text>
              </View>
            ) : records.map((record) => (
              <Pressable key={record.id} style={styles.recordCard} onPress={() => router.push({ pathname: '/record/[id]', params: { id: record.id } })}>
                <Image source={{ uri: record.foto }} style={styles.thumbnail} />
                <View style={styles.recordInfo}>
                  <Text style={styles.recordTitle} numberOfLines={1}>{record.titulo}</Text>
                  <Text style={styles.recordDate}>{dateLabel(record.criado_em)}</Text>
                  <Text style={styles.recordMeta}>{record.rumo == null ? 'Rumo —' : `${directionFor(record.rumo)} · ${Math.round(record.rumo)}°`}</Text>
                </View>
                <Text style={styles.chevron}>›</Text>
              </Pressable>
            ))}
            <Text style={styles.localNote}>●  Armazenado somente neste aparelho</Text>
          </ScrollView>
        </>
      )}

      {screen === 'new' && (
        <>
          {topBar('Novo registro')}
          <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
              <Text style={styles.eyebrow}>NOVA OBSERVAÇÃO</Text>
              <Text style={styles.formTitle}>O que você encontrou?</Text>
              <Heading degrees={heading} direction={directionFor(heading)} />
              {headingError && <Text style={styles.notice}>Este aparelho não forneceu leitura da bússola. O registro pode ser salvo sem rumo.</Text>}
              {photoUri ? (
                <View style={styles.previewWrap}>
                  <Image source={{ uri: photoUri }} style={styles.preview} />
                  <View style={styles.previewCaption}>
                    <Text style={styles.previewLabel}>PRÉVIA · {photoOrigin === 'camera' ? 'CÂMERA' : 'GALERIA'}</Text>
                  <Pressable onPress={() => { setPhotoUri(null); setPhotoOrigin(null); setPhotoHeading(null); }}><Text style={styles.link}>Refazer / escolher outra</Text></Pressable>
                  </View>
                </View>
              ) : (
                <View style={styles.photoActions}>
                  <Button title="Câmera" onPress={() => choosePhoto('camera')} />
                  <Button title="Galeria" secondary onPress={() => choosePhoto('gallery')} />
                </View>
              )}
              <Text style={styles.label}>TÍTULO</Text>
              <TextInput
                style={styles.input}
                value={title}
                onChangeText={setTitle}
                placeholder="Ex.: Rachadura na parede"
                placeholderTextColor="#9AA59C"
                maxLength={80}
                returnKeyType="done"
              />
              <Text style={styles.hint}>
                {photoOrigin === 'camera'
                  ? 'A posição é obtida ao salvar; o rumo fica registrado junto à foto.'
                  : 'A posição e o rumo são coletados no momento em que você salva.'}
              </Text>
              <Button title={saving ? 'Salvando…' : 'Salvar registro'} onPress={saveRecord} disabled={saving} />
              {saving && <ActivityIndicator style={styles.savingSpinner} color={COLORS.green} />}
            </ScrollView>
          </KeyboardAvoidingView>
        </>
      )}

      {screen === 'detail' && selected && (
        <>
          {topBar('Detalhes')}
          <ScrollView contentContainerStyle={styles.page}>
            <Image source={{ uri: selected.foto }} style={styles.detailPhoto} />
            <Text style={styles.eyebrow}>REGISTRO DE CAMPO</Text>
            <Text style={styles.detailTitle}>{selected.titulo}</Text>
            <Text style={styles.detailDate}>{dateLabel(selected.criado_em)}</Text>
            <View style={styles.dataCard}>
              <DataRow label="COORDENADAS" value={selected.latitude == null ? 'Localização indisponível' : `${selected.latitude.toFixed(5)}, ${selected.longitude.toFixed(5)}`} />
              <DataRow label="PRECISÃO DO GPS" value={selected.precisao == null ? 'Não disponível' : `± ${selected.precisao.toFixed(1)} m`} />
              <DataRow label="RUMO" value={selected.rumo == null ? 'Bússola indisponível' : `${directionFor(selected.rumo)} · ${selected.rumo.toFixed(1)}°`} />
              <DataRow label="FOTO DE" value={selected.origem === 'camera' ? 'Câmera' : 'Galeria'} last />
            </View>
            <Text style={styles.hint}>
              {selected.origem === 'camera'
                ? 'O rumo foi capturado junto à foto. A posição corresponde ao momento do salvamento.'
                : 'A posição e o rumo correspondem ao momento do salvamento da foto escolhida na galeria.'}
            </Text>
            {selected.latitude != null && <Button title="Ver posição no mapa" secondary onPress={() => openMap(selected)} />}
            <Button title="Excluir registro" danger secondary onPress={() => deleteRecord(selected)} />
          </ScrollView>
        </>
      )}
    </View>
  );
}

function DataRow({ label, value, last }) {
  return (
    <View style={[styles.dataRow, last && styles.dataRowLast]}>
      <Text style={styles.dataLabel}>{label}</Text>
      <Text style={styles.dataValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: COLORS.paper },
  flex: { flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: COLORS.paper },
  muted: { color: COLORS.muted, fontSize: 14, lineHeight: 21 },
  mutedSmall: { color: COLORS.muted, fontSize: 11, marginTop: 6 },
  topBar: { minHeight: 56, paddingHorizontal: 22, paddingTop: 8, paddingBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  topBrand: { color: COLORS.ink, fontWeight: '700', fontSize: 15, marginRight: 'auto', marginLeft: 12 },
  backText: { color: COLORS.green, fontSize: 15, fontWeight: '700' },
  topMark: { color: COLORS.green, fontWeight: '900', fontSize: 13, letterSpacing: 1, backgroundColor: COLORS.lime, overflow: 'hidden', borderRadius: 9, paddingHorizontal: 9, paddingVertical: 7 },
  page: { paddingHorizontal: 22, paddingBottom: 38 },
  eyebrow: { color: COLORS.green, fontWeight: '800', fontSize: 10, letterSpacing: 1.6, marginTop: 12, marginBottom: 8 },
  pageTitle: { color: COLORS.ink, fontWeight: '800', fontSize: 36, lineHeight: 39, letterSpacing: -1.2 },
  intro: { color: COLORS.muted, fontSize: 14, lineHeight: 21, marginTop: 12, marginBottom: 20, maxWidth: 340 },
  button: { minHeight: 50, borderRadius: 14, backgroundColor: COLORS.green, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, marginBottom: 10 },
  buttonSecondary: { backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.line },
  buttonDanger: { borderColor: '#E9C9C4' },
  buttonDisabled: { opacity: 0.55 },
  buttonPressed: { opacity: 0.82, transform: [{ scale: 0.99 }] },
  buttonText: { color: COLORS.white, fontWeight: '700', fontSize: 15 },
  buttonSecondaryText: { color: COLORS.green },
  buttonDangerText: { color: COLORS.red },
  sectionHeading: { marginTop: 21, marginBottom: 11, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { color: COLORS.ink, fontWeight: '800', fontSize: 20 },
  count: { color: COLORS.muted, fontSize: 12, fontWeight: '600' },
  emptyCard: { backgroundColor: COLORS.white, borderColor: COLORS.line, borderWidth: 1, borderRadius: 18, padding: 20, alignItems: 'flex-start' },
  emptyIcon: { color: COLORS.green, backgroundColor: '#EEF3E4', overflow: 'hidden', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 5, fontSize: 27, marginBottom: 12 },
  emptyTitle: { color: COLORS.ink, fontSize: 16, fontWeight: '700', marginBottom: 6 },
  recordCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.white, borderRadius: 16, borderWidth: 1, borderColor: COLORS.line, padding: 10, marginBottom: 9 },
  thumbnail: { width: 62, height: 62, borderRadius: 11, backgroundColor: '#E9EDE5' },
  recordInfo: { flex: 1, paddingHorizontal: 12 },
  recordTitle: { color: COLORS.ink, fontSize: 14, fontWeight: '700' },
  recordDate: { color: COLORS.muted, fontSize: 11, marginTop: 4 },
  recordMeta: { color: COLORS.green, fontSize: 11, fontWeight: '700', marginTop: 5 },
  chevron: { color: '#9BA9A0', fontSize: 26, paddingHorizontal: 5 },
  localNote: { color: COLORS.muted, fontSize: 11, textAlign: 'center', marginTop: 20 },
  formTitle: { color: COLORS.ink, fontWeight: '800', fontSize: 26, letterSpacing: -0.5, marginBottom: 15 },
  compassCard: { backgroundColor: '#E9F0E5', borderRadius: 18, padding: 16, flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
  compassFace: { width: 86, height: 86, borderRadius: 43, borderWidth: 1, borderColor: '#C5D5C7', alignItems: 'center', justifyContent: 'center', backgroundColor: '#F8FAF4' },
  compassNeedle: { color: COLORS.green, fontSize: 43, lineHeight: 48, position: 'absolute' },
  compassCenter: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.ink },
  compassN: { position: 'absolute', top: 3, color: COLORS.green, fontSize: 9, fontWeight: '900' },
  headingReadout: { flex: 1, marginLeft: 15 },
  kicker: { color: COLORS.green, fontWeight: '800', fontSize: 9, letterSpacing: 1.2 },
  headingNumber: { color: COLORS.ink, fontWeight: '800', fontSize: 27, marginTop: 3 },
  headingDirection: { color: COLORS.green, fontSize: 18 },
  headingUnavailable: { color: COLORS.ink, fontWeight: '700', fontSize: 17, marginTop: 7 },
  notice: { color: '#7E5D24', backgroundColor: '#FFF4D7', borderRadius: 10, padding: 10, fontSize: 12, lineHeight: 17, marginBottom: 12 },
  photoActions: { flexDirection: 'row', gap: 10 },
  previewWrap: { backgroundColor: COLORS.white, borderRadius: 16, overflow: 'hidden', marginBottom: 18, borderWidth: 1, borderColor: COLORS.line },
  preview: { width: '100%', height: 220, backgroundColor: '#E9EDE5' },
  previewCaption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 13, paddingVertical: 11 },
  previewLabel: { color: COLORS.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1 },
  link: { color: COLORS.green, fontSize: 12, fontWeight: '700' },
  label: { color: COLORS.muted, fontWeight: '800', fontSize: 10, letterSpacing: 1, marginTop: 9, marginBottom: 7 },
  input: { minHeight: 50, borderColor: COLORS.line, borderWidth: 1, borderRadius: 13, backgroundColor: COLORS.white, paddingHorizontal: 14, color: COLORS.ink, fontSize: 14, marginBottom: 9 },
  hint: { color: COLORS.muted, fontSize: 12, lineHeight: 18, marginTop: 4, marginBottom: 14 },
  savingSpinner: { marginTop: 2 },
  detailPhoto: { width: '100%', height: 290, borderRadius: 18, backgroundColor: '#E9EDE5', marginBottom: 13 },
  detailTitle: { color: COLORS.ink, fontSize: 27, lineHeight: 32, fontWeight: '800', letterSpacing: -0.5 },
  detailDate: { color: COLORS.muted, fontSize: 13, marginTop: 6, marginBottom: 16 },
  dataCard: { backgroundColor: COLORS.white, borderRadius: 16, borderWidth: 1, borderColor: COLORS.line, paddingHorizontal: 15 },
  dataRow: { paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: COLORS.line },
  dataRowLast: { borderBottomWidth: 0 },
  dataLabel: { color: COLORS.muted, fontSize: 9, fontWeight: '800', letterSpacing: 1, marginBottom: 5 },
  dataValue: { color: COLORS.ink, fontSize: 14, fontWeight: '600' },
});
