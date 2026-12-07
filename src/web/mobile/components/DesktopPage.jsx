// WEB-ONLY. Placeholder used by the stub screens: renders the desktop page component inside the phone Screen so nothing is
// unreachable while a work package has not replaced the stub yet. WPs delete their stub's use of this.
import React, { Suspense } from 'react';
import Screen from './Screen';

export default function DesktopPage({ title, Page, ...screen }) {
    return (
        <Screen title={title} {...screen}>
            <div className="mx-stub-page page-content">
                <Suspense fallback={null}><Page /></Suspense>
            </div>
        </Screen>
    );
}
