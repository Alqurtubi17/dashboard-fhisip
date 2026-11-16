import nodemailer from 'nodemailer'

interface SendEmailParams {
  to: string
  subject: string
  html: string
  text?: string
}

function getMailTransporter() {
  const user =
    process.env.EMAIL_USER ||
    process.env.GMAIL_USER ||
    process.env.SMTP_USER ||
    process.env.EMAIL_SERVER_USER

  const pass =
    process.env.EMAIL_PASS ||
    process.env.GMAIL_PASS ||
    process.env.GMAIL_APP_PASSWORD ||
    process.env.SMTP_PASS ||
    process.env.EMAIL_SERVER_PASSWORD

  if (!user || !pass) {
    return null
  }

  // Bersihkan spasi jika user memasukkan Google App Password dengan spasi (misal: "abcd efgh ijkl mnop")
  const cleanPass = pass.replace(/\s+/g, '')

  const host = process.env.SMTP_HOST || process.env.EMAIL_SERVER_HOST
  const port = parseInt(process.env.SMTP_PORT || process.env.EMAIL_SERVER_PORT || '465', 10)

  // Otomatis gunakan service Google / Gmail jika email menggunakan domain @gmail.com atau host smtp.gmail.com
  const isGmail =
    user.toLowerCase().includes('@gmail.com') ||
    user.toLowerCase().includes('@googlemail.com') ||
    (host && host.includes('gmail.com')) ||
    !host

  if (isGmail && !host) {
    return nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user,
        pass: cleanPass,
      },
    })
  }

  const secure = process.env.SMTP_SECURE === 'true' || port === 465

  return nodemailer.createTransport({
    host: host || 'smtp.gmail.com',
    port: port || 465,
    secure,
    auth: {
      user,
      pass: cleanPass,
    },
  })
}

export async function sendEmail({ to, subject, html, text }: SendEmailParams) {
  const user =
    process.env.EMAIL_USER ||
    process.env.GMAIL_USER ||
    process.env.SMTP_USER ||
    process.env.EMAIL_SERVER_USER

  // Gunakan nama pengirim resmi FHISIP UT dengan email pengirim Google yang diautentikasi
  let from = process.env.EMAIL_FROM || process.env.SMTP_FROM
  if (!from) {
    from = user
      ? `"Portal Mahasiswa FHISIP UT" <${user}>`
      : '"Portal Mahasiswa FHISIP UT" <no-reply-fhisip@ut.ac.id>'
  } else if (user && !from.includes('<') && !from.includes('@')) {
    // Jika EMAIL_FROM hanya berupa nama label (misal: "Portal Mahasiswa FHISIP UT")
    from = `"${from}" <${user}>`
  }

  const transporter = getMailTransporter()

  if (!transporter) {
    // Mode Simulasi / Development ketika kredensial EMAIL_USER & EMAIL_PASS belum diset di .env
    console.log('\n======================================================')
    console.log('📧 [SIMULASI EMAIL DISPATCH]')
    console.log(`Kepada   : ${to}`)
    console.log(`Subjek   : ${subject}`)
    console.log(`Waktu    : ${new Date().toLocaleString('id-ID')}`)
    console.log('Catatan  : EMAIL_USER dan EMAIL_PASS belum diset di .env.')
    console.log('           Email disimulasikan berhasil terkirim.')
    console.log('           Untuk mengirim email nyata via Google:')
    console.log('           Isi EMAIL_USER="alamat@gmail.com"')
    console.log('           Isi EMAIL_PASS="16-karakter-app-password"')
    console.log('======================================================\n')
    return { success: true, simulated: true }
  }

  try {
    const info = await transporter.sendMail({
      from,
      to,
      subject,
      text: text || html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
      html,
    })

    console.log(`📧 [EMAIL TERKIRIM] ke ${to} (MessageId: ${info.messageId})`)
    return { success: true, messageId: info.messageId, simulated: false }
  } catch (error: any) {
    console.error('❌ [EMAIL ERROR] Gagal mengirim email:', error?.message || error)
    return { success: false, error: error?.message || 'Gagal mengirim email' }
  }
}

/**
 * Template Email Verifikasi Akun Registrasi Mahasiswa
 */
export async function sendVerificationEmail(params: {
  to: string
  name: string
  nim: string
  token: string
  otp: string
  baseUrl?: string
}) {
  const { to, name, nim, token, otp } = params
  const baseUrl = params.baseUrl || process.env.NEXTAUTH_URL || 'http://localhost:3000'
  const verifyLink = `${baseUrl}/portal-mahasiswa/verifikasi?token=${token}&nim=${encodeURIComponent(nim)}`

  const subject = `[FHISIP UT] Verifikasi Akun Portal Mahasiswa - Kode OTP: ${otp}`

  const html = `
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Verifikasi Akun Portal Mahasiswa FHISIP</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 0; color: #1e293b; }
    .container { max-width: 580px; margin: 30px auto; background: #ffffff; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.05), 0 8px 10px -6px rgba(0,0,0,0.01); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #001D33 0%, #002B49 50%, #003B64 100%); padding: 32px 24px; text-align: center; color: #ffffff; }
    .header h1 { margin: 10px 0 0 0; font-size: 20px; font-weight: 800; letter-spacing: -0.025em; color: #ffffff; }
    .header p { margin: 4px 0 0 0; font-size: 12px; color: #cbd5e1; }
    .badge-gold { display: inline-block; background-color: #F5A800; color: #001D33; font-weight: 800; font-size: 10px; padding: 4px 10px; border-radius: 9999px; text-transform: uppercase; letter-spacing: 0.05em; }
    .content { padding: 32px 28px; }
    .greeting { font-size: 15px; font-weight: 700; color: #0f172a; margin-bottom: 12px; }
    .text { font-size: 13px; line-height: 1.6; color: #475569; margin-bottom: 24px; }
    .otp-box { background: #f8fafc; border: 2px dashed #002B49; border-radius: 16px; padding: 20px; text-align: center; margin: 24px 0; }
    .otp-label { font-size: 11px; font-weight: 700; text-transform: uppercase; color: #64748b; letter-spacing: 0.05em; margin-bottom: 6px; }
    .otp-code { font-size: 32px; font-weight: 900; letter-spacing: 6px; color: #002B49; font-family: monospace; }
    .otp-expiry { font-size: 11px; color: #dc2626; margin-top: 6px; font-weight: 600; }
    .btn-container { text-align: center; margin: 28px 0; }
    .btn { display: inline-block; background: #002B49; color: #ffffff !important; text-decoration: none; font-size: 13px; font-weight: 700; padding: 14px 28px; border-radius: 12px; box-shadow: 0 4px 14px rgba(0,43,73,0.3); }
    .link-fallback { font-size: 11px; color: #64748b; word-break: break-all; margin-top: 16px; line-height: 1.4; }
    .footer { background: #f1f5f9; padding: 20px; text-align: center; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <span class="badge-gold">Portal Mahasiswa</span>
      <h1>Fakultas Hukum, Ilmu Sosial, dan Ilmu Politik</h1>
      <p>Universitas Terbuka</p>
    </div>
    <div class="content">
      <div class="greeting">Halo, ${name} (NIM: ${nim})</div>
      <p class="text">
        Terima kasih telah mendaftar di <strong>Portal Mahasiswa FHISIP Universitas Terbuka</strong>. Untuk mengaktifkan akun dan memastikan keamanan akses Anda, silakan verifikasi alamat email ini menggunakan kode OTP di bawah ini:
      </p>

      <div class="otp-box">
        <div class="otp-label">Kode Verifikasi (OTP)</div>
        <div class="otp-code">${otp}</div>
        <div class="otp-expiry">⏱️ Berlaku selama 30 menit</div>
      </div>

      <div class="btn-container">
        <a href="${verifyLink}" class="btn" target="_blank">
          Verifikasi Email Secara Langsung &rarr;
        </a>
      </div>

      <p class="link-fallback">
        Jika tombol di atas tidak dapat diklik, salin dan buka tautan berikut pada peramban Anda:<br>
        <a href="${verifyLink}" style="color: #0284c7;">${verifyLink}</a>
      </p>

      <p class="text" style="font-size: 11px; color: #94a3b8; margin-top: 24px;">
        Jika Anda tidak merasa melakukan pendaftaran di Portal Mahasiswa FHISIP UT, mohon abaikan email ini.
      </p>
    </div>
    <div class="footer">
      &copy; ${new Date().getFullYear()} Fakultas Hukum, Ilmu Sosial, dan Ilmu Politik - Universitas Terbuka.<br>
      Pesan ini dikirimkan secara otomatis oleh sistem, mohon tidak membalas email ini.
    </div>
  </div>
</body>
</html>
  `.trim()

  return sendEmail({ to, subject, html })
}

/**
 * Template Email Reset Password Mahasiswa
 */
export async function sendPasswordResetEmail(params: {
  to: string
  name: string
  nim: string
  token: string
  otp: string
  baseUrl?: string
}) {
  const { to, name, nim, token, otp } = params
  const baseUrl = params.baseUrl || process.env.NEXTAUTH_URL || 'http://localhost:3000'
  const resetLink = `${baseUrl}/portal-mahasiswa/reset-password?token=${token}&nim=${encodeURIComponent(nim)}`

  const subject = `[FHISIP UT] Permintaan Atur Ulang Password - Kode OTP: ${otp}`

  const html = `
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Reset Password Portal Mahasiswa FHISIP</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 0; color: #1e293b; }
    .container { max-width: 580px; margin: 30px auto; background: #ffffff; border-radius: 20px; overflow: hidden; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.05), 0 8px 10px -6px rgba(0,0,0,0.01); border: 1px solid #e2e8f0; }
    .header { background: linear-gradient(135deg, #001D33 0%, #002B49 50%, #003B64 100%); padding: 32px 24px; text-align: center; color: #ffffff; }
    .header h1 { margin: 10px 0 0 0; font-size: 20px; font-weight: 800; letter-spacing: -0.025em; color: #ffffff; }
    .header p { margin: 4px 0 0 0; font-size: 12px; color: #cbd5e1; }
    .badge-gold { display: inline-block; background-color: #F5A800; color: #001D33; font-weight: 800; font-size: 10px; padding: 4px 10px; border-radius: 9999px; text-transform: uppercase; letter-spacing: 0.05em; }
    .content { padding: 32px 28px; }
    .greeting { font-size: 15px; font-weight: 700; color: #0f172a; margin-bottom: 12px; }
    .text { font-size: 13px; line-height: 1.6; color: #475569; margin-bottom: 24px; }
    .otp-box { background: #fff1f2; border: 2px dashed #e11d48; border-radius: 16px; padding: 20px; text-align: center; margin: 24px 0; }
    .otp-label { font-size: 11px; font-weight: 700; text-transform: uppercase; color: #9f1239; letter-spacing: 0.05em; margin-bottom: 6px; }
    .otp-code { font-size: 32px; font-weight: 900; letter-spacing: 6px; color: #9f1239; font-family: monospace; }
    .otp-expiry { font-size: 11px; color: #b91c1c; margin-top: 6px; font-weight: 600; }
    .btn-container { text-align: center; margin: 28px 0; }
    .btn { display: inline-block; background: #002B49; color: #ffffff !important; text-decoration: none; font-size: 13px; font-weight: 700; padding: 14px 28px; border-radius: 12px; box-shadow: 0 4px 14px rgba(0,43,73,0.3); }
    .link-fallback { font-size: 11px; color: #64748b; word-break: break-all; margin-top: 16px; line-height: 1.4; }
    .footer { background: #f1f5f9; padding: 20px; text-align: center; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <span class="badge-gold">Keamanan Akun</span>
      <h1>Atur Ulang Password Mahasiswa</h1>
      <p>Fakultas Hukum, Ilmu Sosial, dan Ilmu Politik UT</p>
    </div>
    <div class="content">
      <div class="greeting">Halo, ${name} (NIM: ${nim})</div>
      <p class="text">
        Kami menerima permintaan untuk mengatur ulang password akun Portal Mahasiswa Anda. Masukkan kode OTP berikut pada halaman reset password, atau klik tombol di bawah ini:
      </p>

      <div class="otp-box">
        <div class="otp-label">Kode OTP Reset Password</div>
        <div class="otp-code">${otp}</div>
        <div class="otp-expiry">⏱️ Berlaku selama 15 menit</div>
      </div>

      <div class="btn-container">
        <a href="${resetLink}" class="btn" target="_blank">
          Atur Ulang Password Sekarang &rarr;
        </a>
      </div>

      <p class="link-fallback">
        Tautan alternatif:<br>
        <a href="${resetLink}" style="color: #0284c7;">${resetLink}</a>
      </p>

      <p class="text" style="font-size: 11px; color: #94a3b8; margin-top: 24px;">
        Jika Anda tidak meminta perubahan password ini, segera amankan akun Anda atau hubungi admin fakultas. Akun Anda tetap aman selama kode OTP ini tidak dibagikan kepada siapa pun.
      </p>
    </div>
    <div class="footer">
      &copy; ${new Date().getFullYear()} Fakultas Hukum, Ilmu Sosial, dan Ilmu Politik - Universitas Terbuka.<br>
      Pesan ini dikirimkan secara otomatis oleh sistem, mohon tidak membalas email ini.
    </div>
  </div>
</body>
</html>
  `.trim()

  return sendEmail({ to, subject, html })
}

