"use client"

import { useState } from "react"

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

interface FormSelectProps {
  name: string
  defaultValue: string
  options: { value: string; label: string }[]
  ariaLabel?: string
}

// Select para formularios con server actions. El valor viaja en un <input hidden>
// controlado por React: el <select> nativo oculto de Radix se desincroniza cuando
// el formulario hace reset() tras guardar, y enviaba un protocolo distinto al elegido.
export function FormSelect({ name, defaultValue, options, ariaLabel }: FormSelectProps) {
  const [value, setValue] = useState(defaultValue)
  const [seenDefault, setSeenDefault] = useState(defaultValue)

  // Si el valor guardado cambia desde el servidor, se vuelve a sincronizar.
  if (seenDefault !== defaultValue) {
    setSeenDefault(defaultValue)
    setValue(defaultValue)
  }

  return (
    <>
      <input type="hidden" name={name} value={value} />
      <Select value={value} onValueChange={setValue}>
        <SelectTrigger className="w-full" aria-label={ariaLabel}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  )
}
