import { Suspense } from "react";
import CreateLogisticsBookingPage from "@/modules/logistics/CreateLogisticsBookingPage";

export default function Page() { return <Suspense fallback={null}><CreateLogisticsBookingPage /></Suspense>; }
