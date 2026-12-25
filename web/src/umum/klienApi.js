const KUNCI_TOKEN = 'maggot_token';
const KUNCI_PENGGUNA = 'maggot_pengguna';

export function ambilSesi() {
  const token = localStorage.getItem(KUNCI_TOKEN);
  const penggunaMentah = localStorage.getItem(KUNCI_PENGGUNA);
  return {
    token,
    pengguna: penggunaMentah ? JSON.parse(penggunaMentah) : null,
  };
}

export function simpanSesi(token, pengguna) {
  localStorage.setItem(KUNCI_TOKEN, token);
  localStorage.setItem(KUNCI_PENGGUNA, JSON.stringify(pengguna));
}

export function hapusSesi() {
  localStorage.removeItem(KUNCI_TOKEN);
  localStorage.removeItem(KUNCI_PENGGUNA);
}

export async function ambilApi(alamat, pilihan = {}) {
  const { token } = ambilSesi();
  const tanggapan = await fetch(alamat, {
    ...pilihan,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(pilihan.headers ?? {}),
    },
  });
  const data = await tanggapan.json().catch(() => ({}));
  if (!tanggapan.ok) {
    throw new Error(data.error ?? `Gagal memuat (${tanggapan.status})`);
  }
  return data;
}
