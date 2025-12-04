const express = require('express');
const router = express.Router();
const nodemailer = require('nodemailer');

router.post('/api/contact', async (req, res) => {
  try {
    const { name, company = '-', email, phone = '-', message } = req.body || {};
    if (!name || !email || !message) {
      return res.status(400).json({ ok: false, message: 'Missing required fields: name, email, message' });
    }

    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: parseInt(process.env.SMTP_PORT || '587', 10),
      secure: false,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });

    const mailOptions = {
      from: `${name} <${email}>`,
      to: process.env.ADMIN_EMAIL,
      subject: `New contact form submission from ${name}`,
      text: `Name: ${name}\nCompany: ${company}\nEmail: ${email}\nPhone: ${phone}\n\nMessage:\n${message}`,
      html: `<p><strong>Name:</strong> ${name}</p><p><strong>Company:</strong> ${company}</p><p><strong>Email:</strong> ${email}</p><p><strong>Phone:</strong> ${phone}</p><hr/><p>${message}</p>`
    };

    await transporter.sendMail(mailOptions);

    return res.json({ ok: true, message: 'Message delivered to admin' });
  } catch (err) {
    console.error('Contact email error', err);
    // Surface error to client in a safe way
    return res.status(500).json({ ok: false, message: 'Failed to deliver message. Check server logs.' });
  }
});

module.exports = router;
