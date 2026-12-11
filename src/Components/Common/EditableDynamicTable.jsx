import dayjs from "dayjs";
import { useMemo } from "react";
import DynamicDataTable from "./DynamicDataTable.jsx";
import DynamicFormField from "./DynamicFormField.jsx";
import InputActionDisplay from "./InputActionDisplay.jsx";

function toArrayPath(path) {
  if (Array.isArray(path)) return path;
  if (path === null || path === undefined || path === "") return [];
  return [path];
}

function resolveOptionsLabel(value, options = []) {
  const normalizedOptions = options.map((option) =>
    typeof option === "string" ? { label: option, value: option } : option,
  );

  if (Array.isArray(value)) {
    return value
      .map(
        (item) =>
          normalizedOptions.find((option) => option?.value === item)?.label ||
          item,
      )
      .join(", ");
  }

  return (
    normalizedOptions.find((option) => option?.value === value)?.label ?? value
  );
}

function formatCellValue(value, column, record) {
  if (typeof column.renderView === "function") {
    return column.renderView({ value, column, record });
  }

  if (value === null || value === undefined || value === "") {
    return "--";
  }

  if (column.type === "date") {
    const date = dayjs(value);
    return date.isValid() ? date.format("DD/MM/YYYY") : "--";
  }

  if (column.type === "checkbox" || column.type === "switch") {
    return value ? "Yes" : "No";
  }

  if (column.type === "select" || column.type === "multiselect") {
    return resolveOptionsLabel(value, column.options || []);
  }

  return String(value);
}

function resolveFieldName(record, column, rowPathKey, getFieldName) {
  if (typeof getFieldName === "function") {
    return getFieldName(record, column);
  }

  const rowPath = toArrayPath(record?.[rowPathKey]);
  const fieldKey = column.formField || column.dataIndex || column.key;

  return [...rowPath, fieldKey];
}

function buildLockedWidthStyle(width) {
  if (width === null || width === undefined || width === "") {
    return {};
  }

  return {
    width,
    minWidth: width,
    maxWidth: width,
  };
}

export default function EditableDynamicTable({
  form,
  editing = false,
  columns = [],
  data = [],
  rowPathKey = "formPath",
  getFieldName,
  tableProps = {},
}) {
  const {
    title,
    pageSize,
    total,
    bordered,
    size,
    primaryColor,
    className,
    cardStyle,
    cardBodyStyle,
    pagination,
    showCount,
    noPagination,
    horizontalScroll,
    wrapperStyle,
    headerFontSize,
    bodyFontSize,
    tableStyle,
    ...innerTableProps
  } = tableProps || {};

  const resolvedColumns = useMemo(
    () => {
      const resolveColumns = (sourceColumns) =>
        (sourceColumns || []).map((column) => {
          if (Array.isArray(column.children)) {
            return {
              ...column,
              key: column.key || column.title,
              children: resolveColumns(column.children),
            };
          }

        const lockedWidthStyle = buildLockedWidthStyle(column.width);

        return {
          ...column,
          title: column.title,
          key: column.key || column.dataIndex,
          width: column.width,
          dataIndex: column.dataIndex,
          sorter: editing ? undefined : column.sorter,
          sortOrder: editing ? undefined : column.sortOrder,
          defaultSortOrder: editing ? undefined : column.defaultSortOrder,
          filters: editing ? undefined : column.filters,
          onFilter: editing ? undefined : column.onFilter,
          // onCell: () => ({
          //   style: lockedWidthStyle,
          // }),
          // EditableDynamicTable.jsx
          onCell: (record, rowIndex) => {
            const userCellProps = typeof column.onCell === 'function'
              ? column.onCell(record, rowIndex)
              : (column.onCell || {});

            return {
              ...userCellProps,
              style: {
                ...lockedWidthStyle,
                ...(userCellProps.style || {}),
              },
            };
          },
          onHeaderCell: () => ({
            style: lockedWidthStyle,
          }),
          render: (_, record) => {
            const value = record?.[column.dataIndex];
            const fieldName = resolveFieldName(
              record,
              column,
              rowPathKey,
              getFieldName,
            );
            const resolveColumnValue = (value) =>
              typeof value === "function"
                ? value({ record, column, form, fieldName })
                : value;
            const resolvedAction = column.action
              ? {
                ...column.action,
                onClick: (payload) =>
                  column.action?.onClick?.({
                    ...payload,
                    record,
                    column,
                    form,
                    fieldName,
                    value: form?.getFieldValue?.(fieldName),
                  }),
              }
              : undefined;

            const resolvedDisabled =
              typeof column.disabled === "function"
                ? Boolean(
                  column.disabled({
                    record,
                    column,
                    form,
                    fieldName,
                    value: form?.getFieldValue?.(fieldName),
                  }),
                )
                : Boolean(column.disabled);

            if (editing) {
              if (typeof column.renderEdit === "function") {
                return (
                  <div
                    style={{
                      width: "100%",
                      maxWidth: "100%",
                      minWidth: 0,
                      boxSizing: "border-box",
                      paddingRight: 2,
                    }}
                  >
                    {column.renderEdit({ record, column, form })}
                  </div>
                );
              }

              if (column.editable === false || column.justText) {
                return formatCellValue(value, column, record);
              }

              return (
                <div
                  style={{
                    width: "100%",
                    maxWidth: "100%",
                    minWidth: 0,
                    boxSizing: "border-box",
                    paddingRight: 2,
                  }}
                >
                  <DynamicFormField
                    form={form}
                    name={fieldName}
                    type={column.type || "text"}
                    options={column.options}
                    placeholder={column.placeholder}
                    rules={resolveColumnValue(column.rules)}
                    disabled={resolvedDisabled}
                    hidden={column.hidden}
                    dependencies={resolveColumnValue(column.dependencies)}
                    valuePropName={column.valuePropName}
                    action={resolvedAction}
                    fieldProps={column.fieldProps}
                    formItemProps={{
                      style: { marginBottom: 0 },
                      label: null,
                      ...column.formItemProps,
                    }}
                    onChange={(nextValue) =>
                      column.onChange?.(nextValue, record, column, form)
                    }
                  />
                </div>
              );
            }

            if (column.type === "input-action" && resolvedAction) {
              return (
                <InputActionDisplay
                  value={value}
                  onClick={() => resolvedAction.onClick?.({})}
                  valueWidth={column.inputActionValueWidth}
                  contentPadding={column.inputActionContentPadding}
                />
              );
            }

            return formatCellValue(value, column, record);
          },
        };
        });

      return resolveColumns(columns);
    },
    [columns, editing, form, getFieldName, rowPathKey],
  );

  return (
    <DynamicDataTable
      columns={resolvedColumns}
      data={data}
      title={title}
      pageSize={pageSize}
      total={total}
      bordered={bordered}
      size={size}
      primaryColor={primaryColor}
      className={className}
      cardStyle={cardStyle}
      cardBodyStyle={cardBodyStyle}
      pagination={pagination}
      showCount={showCount}
      noPagination={noPagination}
      horizontalScroll={horizontalScroll}
      wrapperStyle={wrapperStyle}
      headerFontSize={headerFontSize}
      bodyFontSize={bodyFontSize}
      tableStyle={tableStyle}
      tableProps={innerTableProps}
    />
  );
}
