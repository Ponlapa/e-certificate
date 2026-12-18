// Course settings for the AR certificate page. Edit here; no code changes needed.
window.CERT_CONFIG = {
  pageTitle: 'Intensive AI Basic & Gemini 7 Tools - WebAR',
  heading: 'CERTIFICATE OF COMPLETION',
  courseTitle: 'INTENSIVE AI BASIC & GEMINI 7 TOOLS',
  recipientLabel: 'ผู้ผ่านการอบรม',
  dateLabel: 'อบรมเมื่อ',
  // Used when the link carries no date (d=...).
  defaultDate: '2026-12-18',
  // Photo inside the hologram frame, uploaded per training round from the admin page
  // ("อัปโหลดขึ้นเว็บ") straight to the repo (NOT in web/): <roundPhotoDir><YYYY-MM-DD-r>.jpg,
  // picked by d= + r= in the link. Missing file = placeholder is drawn.
  roundPhotoDir: '../assets/rounds/',
  // Used only by links without a round (and the demo page). '' = placeholder.
  eventPhoto: '../assets/event-photo.jpg',
  // Company logo at the top of the certificate (background cut by tools/cut_logo.py).
  logoImage: 'assets/logo.png',
  // true = logo on a white plate (readable on the dark panel); false = logo straight on the panel.
  logoPlate: true,
  // Trainer line under the photo. [] = no line.
  trainerLabel: 'Trainers',
  trainers: ['Phuriphak Panitchob', 'Tanin Thongdee', 'Ponlapa Yothinratanakumton'],
  mascotImage: 'assets/mascot.png',
  // Optional 3D mascot (.glb). Leave '' to use the 2D mascot image.
  mascotModel: '',
  // Name used for saved image files.
  filePrefix: 'AI-Certificate',
  tools: ['GEMINI', 'GEMS', 'DEEP RESEARCH', 'CANVAS', 'NOTEBOOKLM', 'IMAGEN', 'WORKSPACE']
};
