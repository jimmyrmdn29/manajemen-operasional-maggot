import 'dotenv/config';

export const pengaturanLingkungan = {
  port: Number(process.env.PORT ?? 4000),
  lingkunganNode: process.env.NODE_ENV ?? 'development',
  alamatBasisData:
    process.env.DATABASE_URL ??
    'postgresql://maggot:maggot_dev_password@localhost:5432/maggot_bsf',
  kunciRahasiaToken: process.env.JWT_SECRET ?? 'kunci_pengembangan_ganti_di_produksi',
  masaBerlakuToken: process.env.JWT_EXPIRES_IN ?? '1d',
  asalDiizinkanCors: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
};
