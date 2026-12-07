// WEB-ONLY. Coins + level chip (taps through to /momentum). Renders nothing when rewards are off.
//   <CoinChip />   e.g. Screen largeTrailing on Today, and the More header.
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useRewards } from '../../../context/RewardsContext';

export default function CoinChip({ className = '' }) {
    const rewards = useRewards();
    const navigate = useNavigate();
    if (!rewards.enabled || !rewards.ready) return null;
    return (
        <button type="button" className={`mx-coin ${className}`.trim()} onClick={() => navigate('/momentum')}
            aria-label={`${rewards.balance} coins, level ${rewards.level.level} ${rewards.level.title}. Open Momentum`}>
            <span className="mx-coin-dot" aria-hidden="true" />
            <span className="mx-coin-num">{rewards.balance}</span>
            <span className="mx-coin-lvl" aria-hidden="true">Lv {rewards.level.level}</span>
        </button>
    );
}
