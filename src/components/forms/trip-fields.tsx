import { Field } from "@/components/forms/fields";
import { FancySelect } from "@/components/forms/fancy-select";
import { Input } from "@/components/ui/input";

type Place = { id: number; name: string };

/** The vehicle, its driver and the route of a purchase or sale. Plain fields, no separate vehicle list. */
export function TripFields({
  places,
  row,
  defaultFrom,
  defaultTo,
}: {
  defaultFrom?: string;
  defaultTo?: string;
  places: Place[];
  row?: { truckNo: string | null; driverName: string | null; fromPlace: string | null; toPlace: string | null } | null;
}) {
  const placeOpts = places.map((p) => ({ value: p.name, label: p.name }));
  return (
    <>
      <Field label="Vehicle number" htmlFor="f-truckNo">
        <Input id="f-truckNo" name="truckNo" defaultValue={row?.truckNo ?? ""} placeholder="GJ-05-AB-1234" autoComplete="off" className="uppercase" />
      </Field>
      <Field label="Driver name" htmlFor="f-driverName">
        <Input id="f-driverName" name="driverName" defaultValue={row?.driverName ?? ""} placeholder="Who drove" autoComplete="off" />
      </Field>
      <Field label="From" htmlFor="f-fromPlace">
        <FancySelect name="fromPlace" options={[{ value: "", label: "-" }, ...placeOpts]} defaultValue={row ? (row.fromPlace ?? "") : (defaultFrom ?? "")} placeholder="From place…" />
      </Field>
      <Field label="To" htmlFor="f-toPlace">
        <FancySelect name="toPlace" options={[{ value: "", label: "-" }, ...placeOpts]} defaultValue={row ? (row.toPlace ?? "") : (defaultTo ?? "")} placeholder="To place…" />
      </Field>
    </>
  );
}
