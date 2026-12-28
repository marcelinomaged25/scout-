export function Stars({ size = 40 }: { size?: number }) {
    return (
        <img
            className="app-woggle-img"
            src="/images/app-icon.png"
            width={size}
            height={size}
            alt="شعار فريق أشبال"
        />
    );
}
