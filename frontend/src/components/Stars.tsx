export function Stars({ size = 40 }: { size?: number }) {
    return (
        <img
            className="app-woggle-img"
            src="/images/woggle.jpg"
            width={size}
            height={size}
            alt="عقدة الكشافة"
        />
    );
}
