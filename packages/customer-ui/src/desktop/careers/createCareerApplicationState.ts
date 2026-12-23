import type { CareerApplicationResponse, CareersRoleId } from "@in-and-out/domain/careers";
import { createSignal, type Setter } from "solid-js";
import { useCustomerPlatform } from "../../CustomerHomePage";
import { COPY, useLocale, type LocalizedText } from "../i18n";
import {
  buildCareerApplicationPayload,
  submitCareerApplicationRequest,
  validateCvFile,
} from "./cvFileValidation";

export interface CareerApplicationStateSourceProps {
  submitApplication?: (formData: FormData) => Promise<CareerApplicationResponse>;
}

function createCareerApplicationFields() {
  const [name, setName] = createSignal("");
  const [email, setEmail] = createSignal("");
  const [phone, setPhone] = createSignal("");
  const [roleId, setRoleId] = createSignal<CareersRoleId>("threading");
  const [centerLabel, setCenterLabel] = createSignal("");
  const [message, setMessage] = createSignal("");

  const resetFields = () => {
    setName("");
    setEmail("");
    setPhone("");
    setRoleId("threading");
    setCenterLabel("");
    setMessage("");
  };

  return {
    name,
    setName,
    email,
    setEmail,
    phone,
    setPhone,
    roleId,
    setRoleId,
    centerLabel,
    setCenterLabel,
    message,
    setMessage,
    resetFields,
  };
}

function createCvSelectionState(params: {
  setErrorMessage: Setter<string | null>;
  t: (text: LocalizedText) => string;
}) {
  const [selectedFile, setSelectedFile] = createSignal<File | null>(null);
  const [dragActive, setDragActive] = createSignal(false);
  let fileInputRef: HTMLInputElement | undefined;

  const bindFileInput = (el: HTMLInputElement) => {
    fileInputRef = el;
  };

  const validateAndSetFile = (file: File | null) => {
    params.setErrorMessage(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const validationError = validateCvFile(file);
    if (validationError === "invalid-type") {
      setSelectedFile(null);
      params.setErrorMessage(params.t(COPY.careers.invalidFileTypeError));
      return;
    }
    if (validationError === "invalid-size") {
      setSelectedFile(null);
      params.setErrorMessage(params.t(COPY.careers.fileTooLargeError));
      return;
    }
    setSelectedFile(file);
  };

  const clearSelectedFile = () => {
    setSelectedFile(null);
    if (fileInputRef) {
      fileInputRef.value = "";
    }
  };

  return {
    selectedFile,
    dragActive,
    setDragActive,
    bindFileInput,
    validateAndSetFile,
    clearSelectedFile,
  };
}

type CareerApplicationFields = ReturnType<typeof createCareerApplicationFields>;
type CvSelectionState = ReturnType<typeof createCvSelectionState>;

function createCareerSubmitHandler(params: {
  props: CareerApplicationStateSourceProps;
  fields: CareerApplicationFields;
  cvSelection: CvSelectionState;
  submitting: () => boolean;
  setSubmitting: Setter<boolean>;
  setErrorMessage: Setter<string | null>;
  setSubmittedResult: Setter<CareerApplicationResponse | null>;
  locale: () => string;
  t: (text: LocalizedText) => string;
  getApiBaseUrl: () => string;
}) {
  const dispatchSubmission = async (formData: FormData): Promise<CareerApplicationResponse> => {
    if (params.props.submitApplication) {
      return params.props.submitApplication(formData);
    }
    return submitCareerApplicationRequest({
      apiBaseUrl: params.getApiBaseUrl(),
      formData,
      fallbackError: params.t(COPY.careers.submitError),
    });
  };

  return async (event: SubmitEvent) => {
    event.preventDefault();
    if (params.submitting()) return;

    const file = params.cvSelection.selectedFile();
    if (!file) {
      params.setErrorMessage(params.t(COPY.careers.missingCvError));
      return;
    }

    params.setErrorMessage(null);
    params.setSubmitting(true);

    try {
      const formData = buildCareerApplicationPayload({
        name: params.fields.name(),
        email: params.fields.email(),
        phone: params.fields.phone(),
        role: params.t(COPY.careers.roles[params.fields.roleId()]),
        centerLabel: params.fields.centerLabel(),
        message: params.fields.message(),
        locale: params.locale(),
        cv: file,
      });
      params.setSubmittedResult(await dispatchSubmission(formData));
    } catch (err) {
      params.setErrorMessage(
        err instanceof Error && err.message ? err.message : params.t(COPY.careers.submitError),
      );
    } finally {
      params.setSubmitting(false);
    }
  };
}

export function createCareerApplicationState(props: CareerApplicationStateSourceProps) {
  const { locale, t } = useLocale();
  const platform = useCustomerPlatform();

  const [submitting, setSubmitting] = createSignal(false);
  const [errorMessage, setErrorMessage] = createSignal<string | null>(null);
  const [submittedResult, setSubmittedResult] = createSignal<CareerApplicationResponse | null>(
    null,
  );

  const fields = createCareerApplicationFields();
  const cvSelection = createCvSelectionState({ setErrorMessage, t });

  const resetForm = () => {
    setSubmittedResult(null);
    fields.resetFields();
    cvSelection.clearSelectedFile();
    setErrorMessage(null);
  };

  const handleSubmit = createCareerSubmitHandler({
    props,
    fields,
    cvSelection,
    submitting,
    setSubmitting,
    setErrorMessage,
    setSubmittedResult,
    locale,
    t,
    getApiBaseUrl: () => platform().apiBaseUrl ?? "",
  });

  return {
    ...fields,
    ...cvSelection,
    submitting,
    errorMessage,
    submittedResult,
    resetForm,
    handleSubmit,
  };
}

export type CareerApplicationState = ReturnType<typeof createCareerApplicationState>;
