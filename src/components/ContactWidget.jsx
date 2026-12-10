/**
 * ContactWidget.jsx - Floating contact button for CEOTR Ltd
 *
 * Opens a small panel with the company phone number and email address.
 * Messages are not collected here, so nothing is typed into this panel.
 *
 * @returns {JSX.Element} The floating contact widget
 */
import React, { useState, memo } from 'react';
import { MessageCircle, Phone, Mail } from 'lucide-react';
import { COMPANY_INFO } from '../data/demoServices';

const ContactWidget = memo(() => {
  const [open, setOpen] = useState(false);
  const phone = COMPANY_INFO.phone[0];
  const email = COMPANY_INFO.email[0];

  return (
    <div className="fixed bottom-6 right-6 z-50">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-label={open ? 'Close contact options' : 'Open contact options'}
        aria-expanded={open}
        className="bg-gradient-to-r from-primary-600 to-primary-700 hover:from-primary-700 hover:to-primary-800 text-white p-4 rounded-full shadow-xl hover:shadow-2xl transition-all duration-300 transform hover:scale-110 animate-pulse-glow"
      >
        <MessageCircle size={24} />
      </button>

      {open && (
        <div className="absolute bottom-16 right-0 w-72 max-w-[calc(100vw-3rem)] bg-white rounded-2xl shadow-2xl border border-neutral-200 overflow-hidden animate-slide-in">
          <div className="bg-gradient-to-r from-primary-600 to-primary-700 text-white p-4">
            <div className="flex items-center justify-between">
              <h4 className="font-semibold">Contact CEOTR</h4>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="text-white/80 hover:text-white transition-colors w-11 h-11 -m-2 flex items-center justify-center text-xl"
              >
                ×
              </button>
            </div>
          </div>

          <div className="p-4 space-y-3">
            <p className="text-sm text-neutral-700">
              Call or email us about your project. We are available {COMPANY_INFO.businessHours}.
            </p>
            <a
              href={`tel:${phone.replace(/\s/g, '')}`}
              className="flex items-center gap-2 min-h-[44px] text-primary-700 hover:text-primary-800 font-medium"
            >
              <Phone size={16} />
              {phone}
            </a>
            <a
              href={`mailto:${email}`}
              className="flex items-center gap-2 min-h-[44px] text-primary-700 hover:text-primary-800 font-medium break-all"
            >
              <Mail size={16} />
              {email}
            </a>
          </div>
        </div>
      )}
    </div>
  );
});

export default ContactWidget;
