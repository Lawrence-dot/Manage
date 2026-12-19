// src/components/Logo.jsx
export function Logo({ variant = 'full', className = '' }) {
  if (variant === 'icon') {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        fill="none"
        className={className}
        role="img"
        aria-label="LManage"
      >
        <path d="M12,8 H28 V16 H20 V28 H38 V36 H20 V48 H52 V56 H12 Z" fill="#21D19F" />
      </svg>
    );
  }

  if (variant === 'lockup-dark') {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 220 64"
        fill="none"
        className={className}
        role="img"
        aria-label="LManage"
      >
        <path d="M12,8 H28 V16 H20 V28 H38 V36 H20 V48 H52 V56 H12 Z" fill="#21D19F" />
        <text
          x="80" y="32"
          fontFamily="'Newsreader Variable', 'Newsreader', Georgia, 'Times New Roman', serif"
          fontSize="34"
          fontWeight="500"
          letterSpacing="-0.02em"
          dominantBaseline="central"
          fill="#FFFFFF"
        >LManage</text>
      </svg>
    );
  }

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 220 64"
      fill="none"
      className={className}
      role="img"
      aria-label="LManage"
    >
      <path d="M12,8 H28 V16 H20 V28 H38 V36 H20 V48 H52 V56 H12 Z" fill="#21D19F" />
      <text
        x="80" y="32"
        fontFamily="'Newsreader Variable', 'Newsreader', Georgia, 'Times New Roman', serif"
        fontSize="34"
        fontWeight="500"
        letterSpacing="-0.02em"
        dominantBaseline="central"
        fill="#14181F"
      >LManage</text>
    </svg>
  );
}