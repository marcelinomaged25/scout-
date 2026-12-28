export function Stars({ size = 24 }: { size?: number }) {
    return (
        <span className="pt-stars" aria-hidden="true">
            <svg width={size} height={size} viewBox="0 0 28 28" fill="none">
                {/* Scout Fleur-de-lis + Woggle band */}
                <path
                    d="M14 2.5C12.2 5.4 11.4 8.2 11.9 11.8C12.2 13.6 13 15 13 16.5H15C15 15 15.8 13.6 16.1 11.8C16.6 8.2 15.8 5.4 14 2.5Z"
                    fill="currentColor"
                />
                <path
                    d="M11.6 15.6C9.6 14.5 7.9 12.6 7.4 10.6C7 8.9 7.8 7.5 9.1 7.4C7 6.8 4.8 8.3 4.5 10.8C4.2 13.5 6.4 16.2 10.5 17.2L11.6 15.6Z"
                    fill="currentColor"
                />
                <path
                    d="M16.4 15.6C18.4 14.5 20.1 12.6 20.6 10.6C21 8.9 20.2 7.5 18.9 7.4C21 6.8 23.2 8.3 23.5 10.8C23.8 13.5 21.6 16.2 17.5 17.2L16.4 15.6Z"
                    fill="currentColor"
                />
                {/* Woggle ring */}
                <rect
                    x="8.5"
                    y="16.4"
                    width="11"
                    height="3.6"
                    rx="1.2"
                    fill="currentColor"
                    stroke="#0d0d0d"
                    strokeWidth="1.2"
                />
                {/* Neckerchief / Fleur base */}
                <path
                    d="M11.2 20.4H16.8L18.4 24.4C16.9 24.8 15.4 24 14.6 22.8L14 25.5L13.4 22.8C12.6 24 11.1 24.8 9.6 24.4L11.2 20.4Z"
                    fill="currentColor"
                />
            </svg>
        </span>
    );
}
