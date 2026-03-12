import React from 'react';
import { useTranslation } from 'react-i18next';
import '../styles/languageSwitcher.css';

function LanguageSwitcher() {
  const { i18n } = useTranslation();

  const toggleLanguage = () => {
    const newLang = i18n.language === 'en' ? 'mn' : 'en';
    i18n.changeLanguage(newLang);
    localStorage.setItem('language', newLang);
  };

  return (
    <button className="language-switcher" onClick={toggleLanguage} title="Хэл солих">
      {i18n.language === 'en' ? 'EN MN' : 'MN EN'}
    </button>
  );
}

export default LanguageSwitcher;
