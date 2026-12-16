import React from 'react';

export const OrbitLogo: React.FC<{ size?: number }> = ({ size = 32 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-label="Orbit Profiles"
  >
    {/* Chrome-inspired 4-color ring with clean modern geometry */}
    <circle cx="20" cy="20" r="17" stroke="#E1E3E1" strokeWidth="1.5" fill="none" />
    <path
      d="M20 4.5C26.4 4.5 31.9 8.4 34.3 14H20C16.7 14 14 16.7 14 20C14 21.1 14.3 22.1 14.8 23L9.4 13.7C11.9 8.3 15.6 4.5 20 4.5Z"
      fill="#EA4335"
    />
    <path
      d="M34.3 14C35.1 15.8 35.5 17.8 35.5 20C35.5 28.6 28.6 35.5 20 35.5C19.3 35.5 18.7 35.4 18 35.3L25.2 23C25.7 22.1 26 21.1 26 20C26 16.7 23.3 14 20 14H34.3Z"
      fill="#FBBC04"
    />
    <path
      d="M18 35.3C10.4 34.3 4.5 27.8 4.5 20C4.5 17.7 5.1 15.5 6 13.6L9.4 13.7L14.8 23C15.8 24.8 17.8 26 20 26C22.2 26 24.2 24.8 25.2 23L18 35.3Z"
      fill="#34A853"
    />
    <circle cx="20" cy="20" r="7.2" fill="#FFFFFF" />
    <circle cx="20" cy="20" r="5.2" fill="#1A73E8" />
  </svg>
);
